import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { StoreWebhookOutbox } from '../entities/store-webhook-outbox.entity';

const DEFAULT_TIMEOUT_MS = 5000;
const MAX_RETRY_ATTEMPTS = 5;
const MAX_BACKOFF_MS = 5 * 60 * 1000; // 5 minutes
const BASE_BACKOFF_MS = 2000; // 2 seconds

@Injectable()
export class StoreWebhookOutboxWorker {
  private readonly logger = new Logger(StoreWebhookOutboxWorker.name);
  private readonly batchSize = 50;
  private readonly requestTimeoutMs: number;

  constructor(
    @InjectRepository(StoreWebhookOutbox, 'worker') // Use worker connection pool
    private readonly webhookOutboxRepository: Repository<StoreWebhookOutbox>,
    private readonly configService: ConfigService,
  ) {
    this.requestTimeoutMs =
      this.configService.get<number>('STORE_WEBHOOK_TIMEOUT_MS') ||
      DEFAULT_TIMEOUT_MS;
  }

  @Cron(CronExpression.EVERY_30_SECONDS)
  async dispatchPending(): Promise<void> {
    try {
      const buyerApiUrl = this.configService.get<string>('TAZTY_BUYER_API_BASE_URL') ? this.configService.get<string>('TAZTY_BUYER_API_BASE_URL') + '/api' : null;
      if (!buyerApiUrl) {
        this.logger.warn(
          'TAZTY_BUYER_API_BASE_URL not configured. Skipping webhook dispatch run.',
        );
        return;
      }

      const now = new Date();
      const pendingWebhooks = await this.webhookOutboxRepository
        .createQueryBuilder('webhook')
        .where(
          '(webhook.status = :pending AND (webhook.scheduled_at IS NULL OR webhook.scheduled_at <= :now))',
          { pending: 'PENDING', now },
        )
        .orWhere(
          '(webhook.status = :failed AND webhook.scheduled_at IS NOT NULL AND webhook.scheduled_at <= :now)',
          { failed: 'FAILED', now },
        )
        .orderBy('webhook.scheduled_at', 'ASC')
        .addOrderBy('webhook.id', 'ASC')
        .take(this.batchSize)
        .getMany();

      if (pendingWebhooks.length === 0) {
        return;
      }

      this.logger.debug(`Dispatching ${pendingWebhooks.length} store webhooks`);

      for (const webhook of pendingWebhooks) {
        await this.processWebhook(buyerApiUrl, webhook);
      }
    } catch (error) {
      this.logger.error(
        `Error while dispatching store webhooks: ${error.message}`,
        error.stack,
      );
    }
  }

  private async processWebhook(baseUrl: string, webhook: StoreWebhookOutbox): Promise<void> {
    const attemptNumber = webhook.attemptCount + 1;

    await this.webhookOutboxRepository.update(
      { id: webhook.id, status: In(['PENDING', 'FAILED']) },
      {
        status: 'IN_PROGRESS',
        attemptCount: attemptNumber,
        lastAttemptAt: new Date(),
        lastError: null,
      },
    );

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.requestTimeoutMs);

    try {
      const url = this.normalizeUrl(baseUrl, webhook.endpoint);
      const startedAt = Date.now();

      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          accept: 'application/json',
        },
        body: JSON.stringify(webhook.payload),
        signal: controller.signal,
      });

      const durationMs = Date.now() - startedAt;
      this.logger.debug(
        `Webhook ${webhook.id} -> ${webhook.endpoint} responded in ${durationMs}ms with status ${response.status}`,
      );

      if (!response.ok) {
        const responseBody = await response.text();
        throw new Error(
          `Buyer API responded with status ${response.status}: ${responseBody?.slice(0, 500)}`,
        );
      }

      await this.webhookOutboxRepository.update(
        { id: webhook.id },
        {
          status: 'COMPLETED',
          scheduledAt: null,
          lastError: null,
        },
      );
    } catch (error) {
      const retryDelay = this.calculateBackoff(attemptNumber);
      const nextSchedule =
        attemptNumber >= MAX_RETRY_ATTEMPTS
          ? null
          : new Date(Date.now() + retryDelay);

      await this.webhookOutboxRepository.update(
        { id: webhook.id },
        {
          status: attemptNumber >= MAX_RETRY_ATTEMPTS ? 'FAILED' : 'FAILED',
          scheduledAt: nextSchedule,
          lastError: error instanceof Error ? error.message : 'Unknown error',
        },
      );

      if (attemptNumber >= MAX_RETRY_ATTEMPTS) {
        this.logger.error(
          `Webhook ${webhook.id} failed after ${attemptNumber} attempts: ${error instanceof Error ? error.message : error}`,
        );
      } else {
        this.logger.warn(
          `Webhook ${webhook.id} failed (attempt ${attemptNumber}). Retrying in ${retryDelay}ms.`,
        );
      }
    } finally {
      clearTimeout(timeout);
    }
  }

  private normalizeUrl(baseUrl: string, endpoint: string): string {
    const trimmedBase = baseUrl.endsWith('/')
      ? baseUrl.slice(0, -1)
      : baseUrl;
    const trimmedEndpoint = endpoint.startsWith('/')
      ? endpoint
      : `/${endpoint}`;
    return `${trimmedBase}${trimmedEndpoint}`;
  }

  private calculateBackoff(attempt: number): number {
    const delay = BASE_BACKOFF_MS * Math.pow(2, attempt - 1);
    return Math.min(delay, MAX_BACKOFF_MS);
  }
}


