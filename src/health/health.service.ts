import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { ResponseDto } from 'src/shared/response.dto';

export interface PoolStats {
  total?: number;
  idle?: number;
  waiting?: number;
}

export interface DbHealthResult {
  latency_ms: number;
  pool?: PoolStats | null;
}

@Injectable()
export class HealthService {
  constructor(private readonly dataSource: DataSource) {}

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
}

