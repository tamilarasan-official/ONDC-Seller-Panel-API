import { DynamicModule, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { HttpModule } from '@nestjs/axios';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RedisModule } from 'src/redis/redis.module';
import { Invoice } from 'src/invoices/entities/invoice.entity';
import { OutboundSyncQueue } from './entities/outbound-sync-queue.entity';
import { OutboundSyncQueueService } from './outbound-sync.queue.service';
import { OutboundSyncWorkerService } from './outbound-sync.worker.service';
import { resolveOutboundSyncEnabled } from './outbound-sync.enabled';

/**
 * Postgres outbox (`outbound_sync_queue`) + BullMQ producer/worker.
 * **On by default** (requires Redis). Set `OUTBOUND_SYNC_ENABLED=false` to opt out.
 * No Shiprocket/Maps changes. Domain code enqueues when sync is enabled (e.g. buyer webhook).
 */
@Module({})
export class OutboundSyncModule {
  static forRoot(): DynamicModule {
    const enabled = resolveOutboundSyncEnabled(
      process.env.OUTBOUND_SYNC_ENABLED,
    );

    const imports: DynamicModule['imports'] = [
      ConfigModule,
      HttpModule,
      TypeOrmModule.forFeature([OutboundSyncQueue, Invoice]),
    ];

    if (enabled) {
      imports.push(RedisModule);
    }

    const providers: DynamicModule['providers'] = [OutboundSyncQueueService];
    if (enabled) {
      providers.push(OutboundSyncWorkerService);
    }

    return {
      global: true,
      module: OutboundSyncModule,
      imports,
      providers,
      exports: [OutboundSyncQueueService],
    };
  }
}
