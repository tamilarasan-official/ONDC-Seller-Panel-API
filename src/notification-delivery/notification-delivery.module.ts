import { DynamicModule, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RedisModule } from 'src/redis/redis.module';
import { NotificationsModule } from 'src/notifications/notifications.module';
import { NotificationDeliveryOutbox } from './entities/notification-delivery-outbox.entity';
import { NotificationDeliveryQueueService } from './notification-delivery.queue.service';
import { NotificationDeliveryWorkerService } from './notification-delivery.worker.service';
import { resolveNotificationQueueEnabled } from './notification-delivery.enabled';

/**
 * Postgres outbox (`notification_delivery_outbox`) + BullMQ for order-related FCM.
 * On by default when Redis is present. Set NOTIFICATION_QUEUE_ENABLED=false for sync FCM.
 * Worker runs when APP_ROLE is worker|all|both|full (same as outbound-sync consumer).
 */
@Module({})
export class NotificationDeliveryModule {
  static forRoot(): DynamicModule {
    const enabled = resolveNotificationQueueEnabled(
      process.env.NOTIFICATION_QUEUE_ENABLED,
    );

    const imports: DynamicModule['imports'] = [
      ConfigModule,
      NotificationsModule,
      TypeOrmModule.forFeature([NotificationDeliveryOutbox]),
    ];

    if (enabled) {
      imports.push(RedisModule);
    }

    const providers: DynamicModule['providers'] = [
      NotificationDeliveryQueueService,
    ];
    if (enabled) {
      providers.push(NotificationDeliveryWorkerService);
    }

    return {
      global: true,
      module: NotificationDeliveryModule,
      imports,
      providers,
      exports: [NotificationDeliveryQueueService],
    };
  }
}
