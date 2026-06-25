import { HttpService } from '@nestjs/axios';
import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnModuleDestroy,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { firstValueFrom } from 'rxjs';
import { Job, Worker } from 'bullmq';
import Redis from 'ioredis';
import { Repository } from 'typeorm';
import { Invoice } from 'src/invoices/entities/invoice.entity';
import {
  appRoleRunsOutboundConsumer,
  normalizeAppRole,
} from 'src/shared/utils/app-role.util';
import {
  OUTBOUND_JOB_TYPE_DELIVERY_PARTNER_ORDER_CREATE,
  OutboundSyncJobData,
} from './outbound-sync.types';
import { OutboundSyncQueueService } from './outbound-sync.queue.service';

const OUTBOUND_SYNC_QUEUE_NAME = 'outbound-sync';

@Injectable()
export class OutboundSyncWorkerService
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private readonly logger = new Logger(OutboundSyncWorkerService.name);
  private worker: Worker<OutboundSyncJobData> | null = null;
  private workerConnection: Redis | null = null;

  constructor(
    private readonly httpService: HttpService,
    private readonly configService: ConfigService,
    private readonly outboundSyncQueueService: OutboundSyncQueueService,
    @InjectRepository(Invoice)
    private readonly invoiceRepository: Repository<Invoice>,
  ) {}

  onApplicationBootstrap() {
    if (!this.outboundSyncQueueService.isEnabled()) {
      this.logger.log(
        'OutboundSyncWorkerService skipped (outbound sync disabled via OUTBOUND_SYNC_ENABLED)',
      );
      return;
    }

    const appRole = normalizeAppRole(
      this.configService.get<string>('APP_ROLE') ?? process.env.APP_ROLE,
    );

    if (!appRoleRunsOutboundConsumer(appRole)) {
      this.logger.log(
        `OutboundSyncWorkerService disabled (APP_ROLE=${appRole}; use worker|all|both|full to consume BullMQ)`,
      );
      return;
    }

    const host = this.configService.get<string>('REDIS_HOST') || 'localhost';
    const port = this.configService.get<number>('REDIS_PORT') || 6379;
    const password =
      this.configService.get<string>('REDIS_PASSWORD') || undefined;

    this.workerConnection = new Redis({
      host,
      port,
      password,
      maxRetriesPerRequest: null,
      retryStrategy: (times) => Math.min(times * 50, 2000),
    });

    const concurrency =
      Number(this.configService.get('OUTBOUND_SYNC_CONCURRENCY')) || 5;
    const prefix =
      this.configService.get<string>('BULL_PREFIX') || 'tazty-seller';

    this.worker = new Worker<OutboundSyncJobData>(
      OUTBOUND_SYNC_QUEUE_NAME,
      (job) => this.processJob(job),
      {
        connection: this.workerConnection as any,
        concurrency,
        prefix,
      },
    );

    this.worker.on('failed', (job, err) => {
      if (job) {
        const responseBody = (err as any)?.response?.data;
        this.logger.error(
          `Outbound sync job ${job.id} failed (type=${job.data.type}, attempt=${job.attemptsMade}/${job.opts.attempts}): ${err.message}`,
        );
        if (responseBody) {
          this.logger.error(`Target response: ${JSON.stringify(responseBody)}`);
        }
        const maxAttempts = Number(job.opts.attempts) || 5;
        // moveToFailed increments attemptsMade before this event; do not add +1 (avoids off-by-one).
        const attemptsMade = Number(job.attemptsMade) || 0;
        if (attemptsMade >= maxAttempts) {
          const refId = job.data.referenceId;
          if (refId) {
            this.outboundSyncQueueService
              .markOutboxFailedByReference(
                refId,
                job.data.type,
                err.message,
                attemptsMade,
              )
              .catch((e) =>
                this.logger.warn(`Failed to mark outbox failed: ${e.message}`),
              );
          }
        }
      }
    });

    this.worker.on('completed', (job) => {
      this.logger.log(
        `Outbound sync job ${job.id} completed (type=${job.data.type})`,
      );
      const refId = job.data.referenceId;
      if (refId) {
        // moveToCompleted increments attemptsMade before this event; +1 would double-count (e.g. 1st success → 2).
        const attemptsUsed = Number(job.attemptsMade) || 0;
        this.outboundSyncQueueService
          .updateOutboxToSent(refId, job.data.type, attemptsUsed)
          .catch((e) =>
            this.logger.warn(`Failed to mark outbox sent: ${e.message}`),
          );
      }
    });

    this.worker.on('ready', () => {
      this.logger.log(
        `Worker ready, waiting for jobs (queue=${OUTBOUND_SYNC_QUEUE_NAME})`,
      );
    });

    this.logger.log(
      `OutboundSyncWorkerService started (queue=${OUTBOUND_SYNC_QUEUE_NAME}, concurrency=${concurrency}, redis=${host}:${port})`,
    );
  }

  async onModuleDestroy() {
    if (this.worker) {
      await this.worker.close();
      this.worker = null;
    }
    if (this.workerConnection) {
      await this.workerConnection.quit();
      this.workerConnection = null;
    }
  }

  private resolveUrl(data: OutboundSyncJobData): string {
    if (data.target === 'buyer') {
      const fromEnv = process.env.TAZTY_BUYER_API_BASE_URL;
      const fromConfig = this.configService.get<string>(
        'TAZTY_BUYER_API_BASE_URL',
      );
      const base = (fromEnv?.trim() || fromConfig?.trim() || '').replace(
        /\/$/,
        '',
      );
      if (!base) {
        throw new Error('TAZTY_BUYER_API_BASE_URL is not set');
      }
      const path = data.path.startsWith('/') ? data.path : `/${data.path}`;
      if (data.buyerSkipApiPrefix) {
        return `${base}${path}`;
      }
      return `${base}/api${path}`;
    }

    if (data.target === 'delivery_partner') {
      const fromEnv = process.env.TAZTY_DELIVERY_PARTNER_API_BASE_URL;
      const fromConfig = this.configService.get<string>(
        'TAZTY_DELIVERY_PARTNER_API_BASE_URL',
      );
      const base = (fromEnv?.trim() || fromConfig?.trim() || '').replace(
        /\/$/,
        '',
      );
      if (!base) {
        throw new Error('TAZTY_DELIVERY_PARTNER_API_BASE_URL is not set');
      }
      const path = data.path.startsWith('/') ? data.path : `/${data.path}`;
      return `${base}${path}`;
    }

    throw new Error(`Unsupported outbound target: ${(data as any).target}`);
  }

  private async processJob(job: Job<OutboundSyncJobData>): Promise<void> {
    const url = this.resolveUrl(job.data);

    this.logger.log(
      `Processing outbound sync job ${job.id} (type=${job.data.type}, attempt=${job.attemptsMade + 1}) to ${url}`,
    );

    const timeoutMs =
      Number(this.configService.get('OUTBOUND_SYNC_TIMEOUT_MS')) || 10000;

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      ...job.data.headers,
    };

    if (job.data.target === 'delivery_partner') {
      const apiKey =
        this.configService.get<string>('TAZTY_DELIVERY_PARTNER_API_KEY') ||
        process.env.TAZTY_DELIVERY_PARTNER_API_KEY;
      if (apiKey?.trim()) {
        headers['X-API-Key'] = apiKey.trim();
      }
    }

    const method = (job.data.method ?? 'POST').toUpperCase();
    const requestOpts: Parameters<HttpService['request']>[0] = {
      method,
      url,
      headers,
      timeout: timeoutMs,
    };
    if (method !== 'DELETE' || job.data.payload !== undefined) {
      if (job.data.payload !== undefined) {
        requestOpts.data = job.data.payload;
      }
    }

    try {
      const response = await firstValueFrom(
        this.httpService.request(requestOpts),
      );
      this.logger.log(`Target responded ${response.status} for job ${job.id}`);

      if (
        job.data.type === OUTBOUND_JOB_TYPE_DELIVERY_PARTNER_ORDER_CREATE &&
        job.data.invoiceFollowUp
      ) {
        await this.applyDeliveryPartnerOrderCreateToInvoice(
          job.data.invoiceFollowUp,
          response.data,
        );
      }
    } catch (err: any) {
      const status = err?.response?.status;
      const body = err?.response?.data;
      this.logger.error(
        `Target returned ${status ?? 'no response'} for job ${job.id}: ${err.message}`,
      );
      if (body) {
        this.logger.error(`Error body: ${JSON.stringify(body)}`);
      }
      throw err;
    }
  }

  /** Same response handling as sync `pushtoDeliveryPartner` so invoice gets partner refs. */
  private async applyDeliveryPartnerOrderCreateToInvoice(
    followUp: NonNullable<OutboundSyncJobData['invoiceFollowUp']>,
    data: unknown,
  ): Promise<void> {
    const invoice = await this.invoiceRepository.findOne({
      where: { id: followUp.invoiceId },
    });
    if (!invoice) {
      this.logger.warn(
        `Invoice ${followUp.invoiceId} not found after delivery partner order create`,
      );
      return;
    }

    const d = data as Record<string, any>;
    const delivery_order: { id?: unknown } | undefined =
      d?.data?.order || d?.order || d?.data;

    if (delivery_order?.id != null) {
      invoice.delivery_reference_id = String(delivery_order.id);
      invoice.pickup_code = followUp.pickupCode;
      invoice.delivery_code = followUp.deliveryCode;
      await this.invoiceRepository.save(invoice);
      this.logger.log(
        `Saved delivery_reference_id on invoice ${invoice.id} (outbound worker)`,
      );
    } else {
      await this.invoiceRepository.save(invoice);
      this.logger.warn(
        `Delivery partner create response missing order id for invoice ${followUp.invoiceId}`,
      );
    }
  }
}
