import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Queue } from 'bullmq';
import type { Redis } from 'ioredis';
import { Repository } from 'typeorm';
import { NotificationDeliveryOutbox } from './entities/notification-delivery-outbox.entity';
import { resolveNotificationQueueEnabled } from './notification-delivery.enabled';
import {
  NOTIFICATION_DELIVERY_JOB_ORDER_PUSH,
  NOTIFICATION_DELIVERY_QUEUE_NAME,
  NOTIFICATION_OUTBOX_TYPE_INVOICE_STORE_PUSH,
  NOTIFICATION_OUTBOX_TYPE_ORDER_PUSH,
  NotificationDeliveryJobData,
} from './notification-delivery.types';

const OUTBOX_MAX_ATTEMPTS_DEFAULT = 10;

@Injectable()
export class NotificationDeliveryQueueService {
  private readonly logger = new Logger(NotificationDeliveryQueueService.name);
  private readonly queue: Queue<NotificationDeliveryJobData> | null;
  private readonly enabled: boolean;

  constructor(
    private readonly configService: ConfigService,
    @InjectRepository(NotificationDeliveryOutbox)
    private readonly outboxRepository: Repository<NotificationDeliveryOutbox>,
    @Optional() @Inject('REDIS_CLIENT') redisClient: Redis | null,
  ) {
    const fromConfig = this.configService.get<string>(
      'NOTIFICATION_QUEUE_ENABLED',
    );
    const raw =
      fromConfig !== undefined &&
      fromConfig !== null &&
      String(fromConfig).trim() !== ''
        ? String(fromConfig).trim()
        : String(process.env.NOTIFICATION_QUEUE_ENABLED ?? '').trim();
    this.enabled = resolveNotificationQueueEnabled(raw || undefined);

    if (!this.enabled) {
      this.queue = null;
      this.logger.log(
        'Notification delivery queue disabled (NOTIFICATION_QUEUE_ENABLED)',
      );
      return;
    }

    if (!redisClient) {
      throw new Error(
        'Notification queue is enabled (default). Provide Redis / REDIS_CLIENT or set NOTIFICATION_QUEUE_ENABLED=false.',
      );
    }

    const prefix =
      this.configService.get<string>('BULL_PREFIX') || 'tazty-seller';

    this.queue = new Queue<NotificationDeliveryJobData>(
      NOTIFICATION_DELIVERY_QUEUE_NAME,
      {
        connection: redisClient as any,
        prefix,
        defaultJobOptions: {
          attempts: this.getDefaultAttempts(),
          backoff: {
            type: 'exponential',
            delay: this.getDefaultBackoffDelay(),
          },
          removeOnComplete: this.getRemoveOnComplete(),
          removeOnFail: false,
        },
      },
    ) as unknown as Queue<NotificationDeliveryJobData>;

    this.logger.log(
      `Notification delivery queue ready (name=${NOTIFICATION_DELIVERY_QUEUE_NAME}, prefix=${prefix})`,
    );
  }

  isEnabled(): boolean {
    return this.enabled && this.queue != null;
  }

  private getDefaultAttempts(): number {
    const n = Number(
      this.configService.get('NOTIFICATION_QUEUE_ATTEMPTS') ??
        this.configService.get('OUTBOUND_SYNC_ATTEMPTS') ??
        5,
    );
    return n > 0 ? n : 5;
  }

  private getDefaultBackoffDelay(): number {
    const n = Number(
      this.configService.get('NOTIFICATION_QUEUE_BACKOFF_DELAY_MS') ??
        this.configService.get('OUTBOUND_SYNC_BACKOFF_DELAY_MS') ??
        2000,
    );
    return n > 0 ? n : 2000;
  }

  private getRemoveOnComplete(): boolean {
    const val = this.configService.get<string>(
      'NOTIFICATION_QUEUE_REMOVE_ON_COMPLETE',
    );
    if (val === undefined || val === null) return false;
    return val === 'true' || val === '1';
  }

  private getOutboxMaxAttempts(): number {
    const n = Number(
      this.configService.get('NOTIFICATION_QUEUE_OUTBOX_MAX_ATTEMPTS'),
    );
    return n > 0 ? n : OUTBOX_MAX_ATTEMPTS_DEFAULT;
  }

  async getOutboxRow(
    type: string,
    referenceId: string,
  ): Promise<NotificationDeliveryOutbox | null> {
    return this.outboxRepository.findOne({
      where: { type, reference_id: referenceId },
      order: { id: 'DESC' },
    });
  }

  async addOutboxRow(
    type: string,
    referenceId: string,
    payload: Record<string, unknown>,
  ): Promise<NotificationDeliveryOutbox> {
    await this.outboxRepository
      .createQueryBuilder()
      .insert()
      .into(NotificationDeliveryOutbox)
      .values({
        reference_id: referenceId,
        type,
        payload: payload as any,
        status: 'pending',
        attempts: 0,
      })
      .orIgnore()
      .execute();

    const row = await this.getOutboxRow(type, referenceId);
    if (!row) {
      throw new Error(
        `Failed to create or fetch notification outbox row (type=${type}, reference_id=${referenceId})`,
      );
    }
    return row;
  }

  async updateOutboxToQueued(
    id: string,
    jobId?: string | null,
  ): Promise<void> {
    const row = await this.outboxRepository.findOne({ where: { id } });
    if (!row) return;
    if (row.status === 'sent' || row.status === 'skipped') return;

    await this.outboxRepository.update(id, {
      status: 'queued',
      ...(jobId != null ? { bullmq_job_id: String(jobId) } : {}),
      last_error: null,
    });
  }

  async updateOutboxFailed(id: string, lastError: string): Promise<void> {
    const row = await this.outboxRepository.findOne({ where: { id } });
    if (!row) return;
    row.attempts += 1;
    row.last_error = lastError;
    if (row.attempts >= this.getOutboxMaxAttempts()) {
      row.status = 'failed';
    }
    await this.outboxRepository.save(row);
  }

  async updateOutboxToSent(
    referenceId: string,
    type: string,
    attempts?: number,
  ): Promise<void> {
    const row = await this.outboxRepository.findOne({
      where: { reference_id: referenceId, type },
      order: { id: 'DESC' },
    });
    if (!row) return;
    if (row.status === 'skipped') {
      this.logger.log(
        `Notification outbox skipped, not marking sent: type=${type}, reference_id=${referenceId}`,
      );
      return;
    }
    await this.outboxRepository.update(row.id, {
      status: 'sent',
      sent_at: new Date(),
      last_error: null,
      ...(attempts != null ? { attempts } : {}),
    });
    this.logger.log(
      `Notification outbox marked sent: type=${type}, reference_id=${referenceId}`,
    );
  }

  async markOutboxFailedByReference(
    referenceId: string,
    type: string,
    lastError: string,
    attempts?: number,
  ): Promise<void> {
    const row = await this.outboxRepository.findOne({
      where: { reference_id: referenceId, type },
      order: { id: 'DESC' },
    });
    if (!row) return;
    if (row.status === 'sent' || row.status === 'skipped') {
      return;
    }
    await this.outboxRepository.update(row.id, {
      status: 'failed',
      last_error: lastError,
      ...(attempts != null ? { attempts } : {}),
    });
    this.logger.log(
      `Notification outbox marked failed: type=${type}, reference_id=${referenceId}`,
    );
  }

  private shouldSkipEnqueue(
    row: NotificationDeliveryOutbox,
    referenceId: string,
  ): boolean {
    if (row.status === 'sent' || row.status === 'skipped') {
      this.logger.log(
        `Notification outbox skip enqueue (${row.status}): ${referenceId}`,
      );
      return true;
    }
    if (row.status === 'queued') {
      this.logger.log(
        `Notification outbox already queued, skip duplicate: ${referenceId}`,
      );
      return true;
    }
    return false;
  }

  private buildJobData(
    row: NotificationDeliveryOutbox,
    referenceId: string,
    outboxType: string,
  ): NotificationDeliveryJobData {
    const p = row.payload as {
      storeId: number;
      orderId: number;
      status: string;
      notifyStore: boolean;
      notifyEligibleUsers: boolean;
    };
    return {
      storeId: p.storeId,
      orderId: p.orderId,
      status: p.status,
      notifyStore: p.notifyStore,
      notifyEligibleUsers: p.notifyEligibleUsers,
      referenceId,
      outboxType,
    };
  }

  /**
   * After a new order is committed: store + eligible staff FCM.
   */
  async enqueueNewOrderPush(
    storeId: number,
    orderId: number,
  ): Promise<void> {
    if (!this.isEnabled() || !this.queue) {
      throw new Error('Notification delivery queue is not enabled');
    }
    // BullMQ jobId must not contain ":" (see "Custom Id cannot contain :").
    const referenceId = `notif-new-order-${orderId}`;
    const outboxType = NOTIFICATION_OUTBOX_TYPE_ORDER_PUSH;
    const payload: Record<string, unknown> = {
      storeId,
      orderId,
      status: 'pending',
      notifyStore: true,
      notifyEligibleUsers: true,
    };

    const row = await this.addOutboxRow(outboxType, referenceId, payload);
    if (this.shouldSkipEnqueue(row, referenceId)) {
      return;
    }

    const jobData = this.buildJobData(row, referenceId, outboxType);

    try {
      const job = await this.queue.add(
        NOTIFICATION_DELIVERY_JOB_ORDER_PUSH,
        jobData,
        { jobId: referenceId },
      );
      await this.updateOutboxToQueued(row.id, job?.id ?? referenceId);
      this.logger.log(
        `Enqueued new-order notifications reference_id=${referenceId} orderId=${orderId}`,
      );
    } catch (e) {
      const msg = (e as Error)?.message ?? String(e);
      await this.updateOutboxFailed(row.id, msg);
      this.logger.error(`Failed to enqueue new-order notification: ${msg}`);
      throw e;
    }
  }

  /**
   * After generateInvoice: store FCM for billed / cancelled.
   */
  async enqueueInvoiceStorePush(
    storeId: number,
    orderId: number,
    status: 'billed' | 'cancelled',
    invoiceId: number,
  ): Promise<void> {
    if (!this.isEnabled() || !this.queue) {
      throw new Error('Notification delivery queue is not enabled');
    }
    const referenceId = `notif-invoice-store-${invoiceId}`;
    const outboxType = NOTIFICATION_OUTBOX_TYPE_INVOICE_STORE_PUSH;
    const payload: Record<string, unknown> = {
      storeId,
      orderId,
      status,
      notifyStore: true,
      notifyEligibleUsers: false,
    };

    const row = await this.addOutboxRow(outboxType, referenceId, payload);
    if (this.shouldSkipEnqueue(row, referenceId)) {
      return;
    }

    const jobData = this.buildJobData(row, referenceId, outboxType);

    try {
      const job = await this.queue.add(
        NOTIFICATION_DELIVERY_JOB_ORDER_PUSH,
        jobData,
        { jobId: referenceId },
      );
      await this.updateOutboxToQueued(row.id, job?.id ?? referenceId);
      this.logger.log(
        `Enqueued invoice store notification reference_id=${referenceId} invoiceId=${invoiceId} status=${status}`,
      );
    } catch (e) {
      const msg = (e as Error)?.message ?? String(e);
      await this.updateOutboxFailed(row.id, msg);
      this.logger.error(`Failed to enqueue invoice store notification: ${msg}`);
      throw e;
    }
  }

  async getJobCounts(): Promise<Record<string, number> | null> {
    if (!this.queue) return null;
    return (await this.queue.getJobCounts()) as unknown as Record<
      string,
      number
    >;
  }

  async getOutboxSnapshot(): Promise<{
    notification_queue_enabled: boolean;
    queue_ready: boolean;
    bullmq_job_counts: Record<string, number> | null;
    outbox_counts_by_status: Record<string, number>;
  }> {
    const outboxRaw = await this.outboxRepository
      .createQueryBuilder('o')
      .select('o.status', 'status')
      .addSelect('COUNT(*)', 'cnt')
      .groupBy('o.status')
      .getRawMany();

    const outbox_counts_by_status: Record<string, number> = {};
    for (const row of outboxRaw) {
      const status = String(row.status ?? 'unknown');
      outbox_counts_by_status[status] = parseInt(String(row.cnt), 10);
    }

    if (!this.queue) {
      return {
        notification_queue_enabled: this.enabled,
        queue_ready: false,
        bullmq_job_counts: null,
        outbox_counts_by_status,
      };
    }

    const bullmq_job_counts = (await this.queue.getJobCounts()) as unknown as Record<
      string,
      number
    >;

    return {
      notification_queue_enabled: true,
      queue_ready: true,
      bullmq_job_counts,
      outbox_counts_by_status,
    };
  }
}
