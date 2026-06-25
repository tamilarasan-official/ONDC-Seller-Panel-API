import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Queue } from 'bullmq';
import type { Redis } from 'ioredis';
import { EntityManager, Repository } from 'typeorm';
import { OutboundSyncJobData } from './outbound-sync.types';
import { OutboundSyncQueue } from './entities/outbound-sync-queue.entity';
import { resolveOutboundSyncEnabled } from './outbound-sync.enabled';

const OUTBOUND_SYNC_QUEUE_NAME = 'outbound-sync';
const OUTBOX_MAX_ATTEMPTS_DEFAULT = 10;

@Injectable()
export class OutboundSyncQueueService {
  private readonly logger = new Logger(OutboundSyncQueueService.name);
  private readonly queue: Queue<OutboundSyncJobData> | null;
  private readonly enabled: boolean;

  constructor(
    private readonly configService: ConfigService,
    @InjectRepository(OutboundSyncQueue)
    private readonly outboxRepository: Repository<OutboundSyncQueue>,
    @Optional() @Inject('REDIS_CLIENT') redisClient: Redis | null,
  ) {
    const fromConfig = this.configService.get<string>('OUTBOUND_SYNC_ENABLED');
    const raw =
      fromConfig !== undefined &&
      fromConfig !== null &&
      String(fromConfig).trim() !== ''
        ? String(fromConfig).trim()
        : String(process.env.OUTBOUND_SYNC_ENABLED ?? '').trim();
    this.enabled = resolveOutboundSyncEnabled(raw || undefined);

    if (!this.enabled) {
      this.queue = null;
      return;
    }

    if (!redisClient) {
      throw new Error(
        'Outbound sync is enabled (default). Provide Redis / REDIS_CLIENT or set OUTBOUND_SYNC_ENABLED=false.',
      );
    }

    const prefix =
      this.configService.get<string>('BULL_PREFIX') || 'tazty-seller';

    this.queue = new Queue<OutboundSyncJobData>(OUTBOUND_SYNC_QUEUE_NAME, {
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
    }) as unknown as Queue<OutboundSyncJobData>;
  }

  isEnabled(): boolean {
    return this.enabled && this.queue != null;
  }

  private getDefaultAttempts(): number {
    const attempts =
      this.configService.get<number>('OUTBOUND_SYNC_ATTEMPTS') ?? 5;
    return attempts > 0 ? attempts : 5;
  }

  private getDefaultBackoffDelay(): number {
    const delay =
      this.configService.get<number>('OUTBOUND_SYNC_BACKOFF_DELAY_MS') ?? 2000;
    return delay > 0 ? delay : 2000;
  }

  private getRemoveOnComplete(): boolean {
    const val = this.configService.get<string>(
      'OUTBOUND_SYNC_REMOVE_ON_COMPLETE',
    );
    if (val === undefined || val === null) return false;
    return val === 'true' || val === '1';
  }

  private getOutboxMaxAttempts(): number {
    const n = Number(
      this.configService.get('OUTBOUND_SYNC_OUTBOX_MAX_ATTEMPTS'),
    );
    return n > 0 ? n : OUTBOX_MAX_ATTEMPTS_DEFAULT;
  }

  async getOutboxRow(
    type: string,
    referenceId: string,
  ): Promise<OutboundSyncQueue | null> {
    return this.outboxRepository.findOne({
      where: { type, reference_id: referenceId },
      order: { id: 'DESC' },
    });
  }

  async addOutboxRow(
    type: string,
    referenceId: string,
    payload: Record<string, unknown> | unknown[],
  ): Promise<OutboundSyncQueue> {
    await this.outboxRepository
      .createQueryBuilder()
      .insert()
      .into(OutboundSyncQueue)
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
        `Failed to create or fetch outbox row (type=${type}, reference_id=${referenceId})`,
      );
    }
    return row;
  }

  async addOutboxRowInTransaction(
    manager: EntityManager,
    type: string,
    referenceId: string,
    payload: Record<string, unknown> | unknown[],
  ): Promise<OutboundSyncQueue> {
    await manager
      .getRepository(OutboundSyncQueue)
      .createQueryBuilder()
      .insert()
      .into(OutboundSyncQueue)
      .values({
        reference_id: referenceId,
        type,
        payload: payload as any,
        status: 'pending',
        attempts: 0,
      })
      .orIgnore()
      .execute();

    const row = await manager.getRepository(OutboundSyncQueue).findOne({
      where: { type, reference_id: referenceId },
      order: { id: 'DESC' },
    });
    if (!row) {
      throw new Error(
        `Failed to create or fetch outbox row in transaction (type=${type}, reference_id=${referenceId})`,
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
      ...(jobId != null ? { bullmq_job_id: jobId } : {}),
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
        `Outbox already skipped, not marking sent: type=${type}, reference_id=${referenceId}`,
      );
      return;
    }
    await this.outboxRepository.update(row.id, {
      status: 'sent',
      sent_at: new Date(),
      last_error: null,
      ...(attempts != null ? { attempts } : {}),
    });
    this.logger.log(`Outbox marked sent: type=${type}, reference_id=${referenceId}`);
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
    this.logger.log(`Outbox marked failed: type=${type}, reference_id=${referenceId}`);
  }

  /**
   * Insert outbox row and enqueue a job. Callers (Phase 2+) build {@link OutboundSyncJobData}.
   * Uses `data.referenceId` as BullMQ job id when present.
   */
  async enqueueOutboundJob(data: OutboundSyncJobData): Promise<string | null> {
    if (!this.isEnabled() || !this.queue) {
      throw new Error('Outbound sync queue is not enabled');
    }

    const row = await this.addOutboxRow(
      data.type,
      data.referenceId,
      data.payload ?? {},
    );

    try {
      const job = await this.queue.add(data.type, data, {
        jobId: data.referenceId,
      });
      await this.updateOutboxToQueued(row.id, job?.id ?? data.referenceId);
      this.logger.log(
        `Enqueued outbound job type=${data.type} reference_id=${data.referenceId}`,
      );
      return job?.id ?? data.referenceId;
    } catch (e) {
      const msg = (e as Error)?.message ?? String(e);
      await this.updateOutboxFailed(row.id, msg);
      this.logger.error(`Failed to enqueue outbound job: ${msg}`);
      throw e;
    }
  }

  /**
   * BullMQ depth + outbox row counts for monitoring (`GET /health/outbound-sync`).
   */
  async getOperationsSnapshot(): Promise<{
    outbound_sync_enabled: boolean;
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
        outbound_sync_enabled: this.enabled,
        queue_ready: false,
        bullmq_job_counts: null,
        outbox_counts_by_status,
      };
    }

    const bullmq_job_counts = await this.queue.getJobCounts();

    return {
      outbound_sync_enabled: true,
      queue_ready: true,
      bullmq_job_counts,
      outbox_counts_by_status,
    };
  }
}
