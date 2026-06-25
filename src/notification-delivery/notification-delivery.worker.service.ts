import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnModuleDestroy,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Job, Worker } from 'bullmq';
import Redis from 'ioredis';
import { NotificationsService } from 'src/notifications/notifications.service';
import {
  appRoleRunsOutboundConsumer,
  normalizeAppRole,
} from 'src/shared/utils/app-role.util';
import { NotificationDeliveryQueueService } from './notification-delivery.queue.service';
import {
  NOTIFICATION_DELIVERY_JOB_ORDER_PUSH,
  NOTIFICATION_DELIVERY_QUEUE_NAME,
  NotificationDeliveryJobData,
} from './notification-delivery.types';

@Injectable()
export class NotificationDeliveryWorkerService
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private readonly logger = new Logger(NotificationDeliveryWorkerService.name);
  private worker: Worker<NotificationDeliveryJobData> | null = null;
  private workerConnection: Redis | null = null;

  constructor(
    private readonly configService: ConfigService,
    private readonly notificationDeliveryQueueService: NotificationDeliveryQueueService,
    private readonly notificationsService: NotificationsService,
  ) {}

  onApplicationBootstrap() {
    if (!this.notificationDeliveryQueueService.isEnabled()) {
      this.logger.log(
        'NotificationDeliveryWorkerService skipped (notification queue disabled)',
      );
      return;
    }

    const appRole = normalizeAppRole(
      this.configService.get<string>('APP_ROLE') ?? process.env.APP_ROLE,
    );

    if (!appRoleRunsOutboundConsumer(appRole)) {
      this.logger.log(
        `NotificationDeliveryWorkerService disabled (APP_ROLE=${appRole}; use worker|all|both|full to consume BullMQ)`,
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
      Number(this.configService.get('NOTIFICATION_QUEUE_CONCURRENCY')) || 10;
    const prefix =
      this.configService.get<string>('BULL_PREFIX') || 'tazty-seller';

    this.worker = new Worker<NotificationDeliveryJobData>(
      NOTIFICATION_DELIVERY_QUEUE_NAME,
      (job) => this.processJob(job),
      {
        connection: this.workerConnection as any,
        concurrency,
        prefix,
      },
    );

    this.worker.on('failed', (job, err) => {
      if (!job) return;
      this.logger.error(
        `Notification job ${job.id} failed (attempt=${job.attemptsMade}/${job.opts.attempts}): ${err.message}`,
      );
      const ref = job.data?.referenceId;
      const otype = job.data?.outboxType;
      if (!ref || !otype) return;
      const maxAttempts = Number(job.opts.attempts) || 5;
      const attemptsMade = Number(job.attemptsMade) || 0;
      if (attemptsMade >= maxAttempts) {
        this.notificationDeliveryQueueService
          .markOutboxFailedByReference(ref, otype, err.message, attemptsMade)
          .catch((e) =>
            this.logger.warn(`Failed to mark notification outbox failed: ${e.message}`),
          );
      }
    });

    this.worker.on('completed', (job) => {
      this.logger.log(
        `Notification job ${job.id} completed (orderId=${job.data.orderId}, status=${job.data.status})`,
      );
      const ref = job.data?.referenceId;
      const otype = job.data?.outboxType;
      if (!ref || !otype) return;
      const attemptsUsed = Number(job.attemptsMade) || 0;
      this.notificationDeliveryQueueService
        .updateOutboxToSent(ref, otype, attemptsUsed)
        .catch((e) =>
          this.logger.warn(`Failed to mark notification outbox sent: ${e.message}`),
        );
    });

    this.worker.on('ready', () => {
      this.logger.log(
        `Notification worker ready (queue=${NOTIFICATION_DELIVERY_QUEUE_NAME})`,
      );
    });

    this.logger.log(
      `NotificationDeliveryWorkerService started (queue=${NOTIFICATION_DELIVERY_QUEUE_NAME}, concurrency=${concurrency}, redis=${host}:${port})`,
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

  private async processJob(
    job: Job<NotificationDeliveryJobData>,
  ): Promise<void> {
    if (job.name !== NOTIFICATION_DELIVERY_JOB_ORDER_PUSH) {
      this.logger.warn(`Unknown job name: ${job.name}`);
      return;
    }

    const {
      storeId,
      orderId,
      status,
      notifyStore,
      notifyEligibleUsers,
    } = job.data;

    if (notifyStore) {
      await this.notificationsService.sendOrderNotificationToStore(
        storeId,
        orderId,
        status,
      );
    }

    if (notifyEligibleUsers) {
      await this.notificationsService.sendOrderNotificationToEligibleUsers(
        storeId,
        orderId,
        status,
      );
    }
  }
}
