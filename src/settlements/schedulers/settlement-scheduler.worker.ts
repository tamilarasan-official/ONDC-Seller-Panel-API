import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SchedulerRegistry } from '@nestjs/schedule';
import { CronJob } from 'cron';
import { SettlementsService } from '../settlements.service';

@Injectable()
export class SettlementSchedulerWorker implements OnModuleInit {
  private readonly logger = new Logger(SettlementSchedulerWorker.name);
  private isProcessing = false; // Execution lock to prevent overlapping runs
  private readonly cronExpression: string;
  private readonly schedulerEnabled: boolean;

  constructor(
    private readonly settlementsService: SettlementsService,
    private readonly configService: ConfigService,
    private readonly schedulerRegistry: SchedulerRegistry,
  ) {
    // Read cron expression from .env (default: 0 2 * * * = 2 AM daily)
    this.cronExpression = this.configService.get<string>('AUTO_SETTLEMENTS_CRON', '0 2 * * *');
    const enabled = this.configService.get<string>('AUTO_SETTLEMENTS_SCHEDULER_ENABLED');
    this.schedulerEnabled = enabled == null ? true : enabled.toLowerCase() === 'true';
  }

  async onModuleInit() {
    if (!this.schedulerEnabled) {
      this.logger.log('SettlementSchedulerWorker disabled via AUTO_SETTLEMENTS_SCHEDULER_ENABLED=false');
      return;
    }
    this.logger.log('SettlementSchedulerWorker initialized');
    
    // Register cron job dynamically with configurable timing
    const job = new CronJob(
      this.cronExpression,
      () => {
        this.logger.log('⏰ Auto settlements cron tick fired');
        this.createAutomaticSettlements();
      },
      null,
      true,
      'Asia/Kolkata', // IST timezone
    );
    
    this.schedulerRegistry.addCronJob('auto-settlements', job);
    this.logger.log(`✅ Auto settlements cron job registered - Schedule: ${this.cronExpression} (IST)`);
  }

  /**
   * Automatic settlement creation cron job
   * Runs based on AUTO_SETTLEMENTS_CRON env variable (default: daily at 2 AM)
   * Processes all eligible orders for all stores
   */
  async createAutomaticSettlements(): Promise<void> {
    // Prevent overlapping executions
    if (this.isProcessing) {
      this.logger.warn(
        'Previous automatic settlement creation still in progress. Skipping this execution to prevent overlap.',
      );
      return;
    }

    this.isProcessing = true;
    const startTime = Date.now();

    try {
      this.logger.log('🚀 Starting automatic settlement creation cron job...');

      // Call the service method to create settlements for all stores
      const result = await this.settlementsService.createAutomaticSettlementsForAllStores();

      const duration = Date.now() - startTime;
      this.logger.log(
        `✅ Automatic settlement creation completed in ${duration}ms`,
      );
      
      if (result?.data) {
        this.logger.log(
          `📊 Results: ${result.data.settlementsCreated} settlements created, ` +
          `${result.data.processed} stores processed, ` +
          `${result.data.skipped} skipped, ` +
          `${result.data.failed} failed`,
        );
      }
    } catch (error) {
      const duration = Date.now() - startTime;
      this.logger.error(
        `❌ Error in automatic settlement creation after ${duration}ms: ${error.message}`,
        error.stack,
      );
    } finally {
      this.isProcessing = false;
    }
  }
}


















