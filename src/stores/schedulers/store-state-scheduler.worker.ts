import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, LessThanOrEqual } from 'typeorm';
import { StoreOperationalState } from '../entities/store-operational-state.entity';
import { StoreStateService } from '../store-state.service';

@Injectable()
export class StoreStateSchedulerWorker implements OnModuleInit {
  private readonly logger = new Logger(StoreStateSchedulerWorker.name);
  private readonly pollIntervalMs: number;
  private readonly BATCH_SIZE = 500;

  constructor(
    @InjectRepository(StoreOperationalState)
    private readonly operationalStateRepository: Repository<StoreOperationalState>,
    private readonly storeStateService: StoreStateService,
    private readonly configService: ConfigService,
  ) {
    this.pollIntervalMs =
      this.configService.get<number>('STORE_STATE_POLL_INTERVAL_MS') || 60000;
  }

  async onModuleInit() {
    this.logger.log(
      `StoreStateSchedulerWorker initialized (poll interval: ${this.pollIntervalMs}ms)`,
    );
    
    // Run once on startup to clean up stale states
    await this.cleanupStaleStates();
  }

  /**
   * Periodic poller that checks stores with next_change_at <= now()
   * and recomputes their operational state
   * 
   * Runs every minute (configurable via CronExpression)
   */
  @Cron(CronExpression.EVERY_MINUTE)
  async pollAndRecompute(): Promise<void> {
    try {
      const now = new Date();

      // Find stores that need state recomputation
      const storesToUpdate = await this.operationalStateRepository.find({
        where: {
          next_change_at: LessThanOrEqual(now),
        },
        order: {
          next_change_at: 'ASC',
        },
        take: this.BATCH_SIZE,
      });

      if (storesToUpdate.length === 0) {
        return;
      }

      this.logger.debug(
        `Found ${storesToUpdate.length} stores needing state recomputation`,
      );

      // Recompute state for each store
      const recomputePromises = storesToUpdate.map((state) =>
        this.storeStateService
          .recomputeAndProject(state.storeId, now)
          .catch((error) => {
            this.logger.error(
              `Failed to recompute state for store ${state.storeId}: ${error.message}`,
              error.stack,
            );
            return null;
          }),
      );

      await Promise.all(recomputePromises);

      this.logger.log(
        `Completed state recomputation for ${storesToUpdate.length} stores`,
      );
    } catch (error) {
      this.logger.error(
        `Error in pollAndRecompute: ${error.message}`,
        error.stack,
      );
    }
  }

  /**
   * Clean up stale states on startup
   */
  private async cleanupStaleStates(): Promise<void> {
    try {
      const now = new Date();

      // Find all stores with stale next_change_at
      const staleStates = await this.operationalStateRepository.find({
        where: {
          next_change_at: LessThanOrEqual(now),
        },
      });

      if (staleStates.length > 0) {
        this.logger.log(
          `Cleaning up ${staleStates.length} stale operational states`,
        );

        // Recompute all stale states
        for (const state of staleStates) {
          try {
            await this.storeStateService.recomputeAndProject(state.storeId, now);
          } catch (error) {
            this.logger.error(
              `Failed to cleanup stale state for store ${state.storeId}: ${error.message}`,
            );
          }
        }
      }
    } catch (error) {
      this.logger.error(
        `Error during cleanup: ${error.message}`,
        error.stack,
      );
    }
  }
}

