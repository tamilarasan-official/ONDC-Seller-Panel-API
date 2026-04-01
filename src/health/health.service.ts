import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { ResponseDto } from 'src/shared/response.dto';
import { OutboundSyncQueueService } from 'src/outbound-sync/outbound-sync.queue.service';
import { NotificationDeliveryQueueService } from 'src/notification-delivery/notification-delivery.queue.service';
import {
  appRoleRunsOutboundConsumer,
  describeAppRole,
  normalizeAppRole,
} from 'src/shared/utils/app-role.util';

export interface PoolStats {
  total?: number;
  idle?: number;
  waiting?: number;
}

export interface DbHealthResult {
  latency_ms: number;
  pool?: PoolStats | null;
}

export interface OutboundSyncHealthResult {
  app_role: string;
  /** Whether this role is expected to run the outbound BullMQ consumer. */
  outbound_consumer_expected: boolean;
  app_role_description: string;
  snapshot: Awaited<
    ReturnType<OutboundSyncQueueService['getOperationsSnapshot']>
  >;
}

export interface NotificationDeliveryHealthResult {
  app_role: string;
  notification_consumer_expected: boolean;
  app_role_description: string;
  snapshot: Awaited<
    ReturnType<NotificationDeliveryQueueService['getOutboxSnapshot']>
  >;
}

@Injectable()
export class HealthService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly outboundSyncQueueService: OutboundSyncQueueService,
    private readonly notificationDeliveryQueueService: NotificationDeliveryQueueService,
  ) {}

  async checkDatabase(): Promise<DbHealthResult> {
    const start = process.hrtime.bigint();

    try {
      await this.dataSource.query('SELECT 1');

      const end = process.hrtime.bigint();
      const latencyMs = Number(end - start) / 1_000_000;

      return {
        latency_ms: Math.round(latencyMs * 100) / 100,
        pool: this.getPoolStats(),
      };
    } catch (error) {
      throw new ServiceUnavailableException(
        new ResponseDto(
          false,
          'Database connectivity check failed',
          503,
          {
            reason: error?.message ?? 'Unknown error',
          },
        ),
      );
    }
  }

  private getPoolStats(): PoolStats | null {
    const driver: any = this.dataSource.driver;
    const pool: any =
      driver?.master?.pool ??
      driver?.postgres?.pool ??
      driver?.pool ??
      null;

    if (!pool) {
      return null;
    }

    return {
      total: this.safeNumber(pool.totalCount),
      idle: this.safeNumber(pool.idleCount),
      waiting: this.safeNumber(pool.waitingCount ?? pool.waiting),
    };
  }

  private safeNumber(value: any): number | undefined {
    if (typeof value === 'number' && !Number.isNaN(value)) {
      return value;
    }
    return undefined;
  }

  async checkOutboundSync(): Promise<OutboundSyncHealthResult> {
    const snapshot =
      await this.outboundSyncQueueService.getOperationsSnapshot();
    const app_role = normalizeAppRole(process.env.APP_ROLE);
    return {
      app_role,
      outbound_consumer_expected: appRoleRunsOutboundConsumer(app_role),
      app_role_description: describeAppRole(app_role),
      snapshot,
    };
  }

  async checkNotificationDelivery(): Promise<NotificationDeliveryHealthResult> {
    const snapshot =
      await this.notificationDeliveryQueueService.getOutboxSnapshot();
    const app_role = normalizeAppRole(process.env.APP_ROLE);
    return {
      app_role,
      notification_consumer_expected: appRoleRunsOutboundConsumer(app_role),
      app_role_description: describeAppRole(app_role),
      snapshot,
    };
  }
}

