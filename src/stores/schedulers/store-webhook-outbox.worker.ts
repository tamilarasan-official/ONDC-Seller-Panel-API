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
  private readonly batchSize: number;
  private readonly concurrentBatchSize: number;
  private readonly requestTimeoutMs: number;
  private readonly schedulerEnabled: boolean;
  private isProcessing = false; // Execution lock to prevent overlapping runs

  constructor(
    @InjectRepository(StoreWebhookOutbox, 'worker') // Use worker connection pool
    private readonly webhookOutboxRepository: Repository<StoreWebhookOutbox>,
    private readonly configService: ConfigService,
  ) {
    this.batchSize =
      this.configService.get<number>('STORE_WEBHOOK_BATCH_SIZE') || 20;
    this.concurrentBatchSize =
      this.configService.get<number>('STORE_WEBHOOK_CONCURRENT_BATCH') || 5;
    this.requestTimeoutMs =
      this.configService.get<number>('STORE_WEBHOOK_TIMEOUT_MS') ||
      DEFAULT_TIMEOUT_MS;
    const enabled = this.configService.get<string>('STORE_WEBHOOK_SCHEDULER_ENABLED');
    this.schedulerEnabled = enabled == null ? true : enabled.toLowerCase() === 'true';
  }

  @Cron(CronExpression.EVERY_30_SECONDS)
  async dispatchPending(): Promise<void> {
    if (!this.schedulerEnabled) {
      return;
    }
    // Prevent overlapping executions
    if (this.isProcessing) {
      this.logger.warn(
        'Previous webhook dispatch still in progress. Skipping this execution to prevent overlap.',
      );
      return;
    }

    this.isProcessing = true;
    const startTime = Date.now();

    try {
      const buyerApiUrl = this.configService.get<string>('TAZTY_BUYER_API_BASE_URL')
        ? this.configService.get<string>('TAZTY_BUYER_API_BASE_URL') + '/api'
        : null;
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

      this.logger.debug(
        `Dispatching ${pendingWebhooks.length} store webhooks (processing ${this.concurrentBatchSize} concurrently)`,
      );

      // Process webhooks in concurrent batches
      let successCount = 0;
      let failureCount = 0;

      for (
        let i = 0;
        i < pendingWebhooks.length;
        i += this.concurrentBatchSize
      ) {
        const batch = pendingWebhooks.slice(i, i + this.concurrentBatchSize);

        const batchResults = await Promise.allSettled(
          batch.map((webhook) => this.processWebhook(buyerApiUrl, webhook)),
        );

        // Count successes and failures
        batchResults.forEach((result) => {
          if (result.status === 'fulfilled') {
            successCount++;
          } else {
            failureCount++;
          }
        });

        // Small delay between batches to allow connections to be released
        if (i + this.concurrentBatchSize < pendingWebhooks.length) {
          await new Promise((resolve) => setTimeout(resolve, 50));
        }
      }

      const duration = Date.now() - startTime;
      this.logger.log(
        `Processed ${pendingWebhooks.length} webhooks in ${duration}ms (${successCount} succeeded, ${failureCount} failed)`,
      );

      // Log warning if execution took too long
      if (duration > 25000) {
        this.logger.warn(
          `Webhook dispatch took ${duration}ms (>25s). Consider reducing batch size or increasing concurrent batch size.`,
        );
      }

      // Check backlog size and log warning if high
      const backlogCount = await this.getBacklogCount();
      if (backlogCount > 500) {
        this.logger.error(
          `Critical webhook backlog: ${backlogCount} pending webhooks. Immediate attention required!`,
        );
      } else if (backlogCount > 100) {
        this.logger.warn(
          `High webhook backlog detected: ${backlogCount} pending webhooks. Consider scaling up processing.`,
        );
      }
    } catch (error) {
      this.logger.error(
        `Error while dispatching store webhooks: ${error.message}`,
        error.stack,
      );
    } finally {
      this.isProcessing = false;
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
          status: attemptNumber >= MAX_RETRY_ATTEMPTS ? 'FAILED' : 'PENDING',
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

  /**
   * Get the count of pending webhooks in the backlog
   */
  private async getBacklogCount(): Promise<number> {
    try {
      const now = new Date();
      return await this.webhookOutboxRepository
        .createQueryBuilder('webhook')
        .where('webhook.status = :pending', { pending: 'PENDING' })
        .orWhere(
          '(webhook.status = :failed AND webhook.scheduled_at IS NOT NULL AND webhook.scheduled_at <= :now)',
          { failed: 'FAILED', now },
        )
        .getCount();
    } catch (error) {
      this.logger.error(`Failed to get backlog count: ${error.message}`);
      return 0;
    }
  }
}


