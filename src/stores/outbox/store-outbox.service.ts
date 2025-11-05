import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, LessThanOrEqual, IsNull } from 'typeorm';
import { StoreOutboxEvent } from '../entities/store-outbox-event.entity';
import { StoreEventsPublisher } from '../publishers/store-events.publisher';
import { DataSource } from 'typeorm';

@Injectable()
export class StoreOutboxService {
  private readonly logger = new Logger(StoreOutboxService.name);
  private readonly BATCH_SIZE = 500;

  constructor(
    @InjectRepository(StoreOutboxEvent)
    private readonly outboxRepository: Repository<StoreOutboxEvent>,
    private readonly publisher: StoreEventsPublisher,
    private readonly dataSource: DataSource,
  ) {}

  /**
   * Relay unprocessed outbox events to RabbitMQ
   * 
   * Fetches unprocessed events (processed_at IS NULL) ordered by created_at,
   * publishes them to RabbitMQ, and marks them as processed.
   */
  async relayUnprocessed(): Promise<number> {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      // Fetch unprocessed events, ordered by creation time
      const unprocessedEvents = await queryRunner.manager.find(StoreOutboxEvent, {
        where: {
          processedAt: IsNull(),
        },
        order: {
          createdAt: 'ASC',
        },
        take: this.BATCH_SIZE,
      });

      if (unprocessedEvents.length === 0) {
        await queryRunner.rollbackTransaction();
        return 0;
      }

      let processedCount = 0;
      const now = new Date();

      for (const event of unprocessedEvents) {
        try {
          // Publish to RabbitMQ
          await this.publisher.publish(event.type, event.payload);

          // Mark as processed in the same transaction
          event.processedAt = now;
          await queryRunner.manager.save(StoreOutboxEvent, event);

          processedCount++;
        } catch (error) {
          this.logger.error(
            `Failed to relay event ${event.id}: ${error.message}`,
            error.stack,
          );
          // Continue with next event, don't fail the entire batch
        }
      }

      await queryRunner.commitTransaction();
      
      if (processedCount > 0) {
        this.logger.log(
          `Relayed ${processedCount} outbox events to RabbitMQ`,
        );
      }

      return processedCount;
    } catch (error) {
      await queryRunner.rollbackTransaction();
      this.logger.error(
        `Failed to relay outbox events: ${error.message}`,
        error.stack,
      );
      throw error;
    } finally {
      await queryRunner.release();
    }
  }

  /**
   * Clean up old processed events (optional, for maintenance)
   * 
   * @param olderThan Delete events older than this date (default: 30 days)
   */
  async cleanupProcessedEvents(olderThan?: Date): Promise<number> {
    const cutoffDate =
      olderThan || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000); // 30 days default

    const result = await this.outboxRepository.delete({
      processedAt: LessThanOrEqual(cutoffDate),
    });

    if (result.affected && result.affected > 0) {
      this.logger.log(
        `Cleaned up ${result.affected} old processed outbox events`,
      );
    }

    return result.affected || 0;
  }
}

