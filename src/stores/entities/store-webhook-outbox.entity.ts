import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export type StoreWebhookStatus = 'PENDING' | 'IN_PROGRESS' | 'FAILED' | 'COMPLETED';

@Entity('store_webhook_outbox')
export class StoreWebhookOutbox {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'integer', name: 'store_id' })
  @Index()
  storeId: number;

  @Column({ type: 'varchar', length: 255 })
  endpoint: string;

  @Column({ type: 'jsonb' })
  payload: Record<string, unknown>[];

  @Column({ type: 'varchar', length: 50, default: 'PENDING' })
  status: StoreWebhookStatus;

  @Column({ type: 'integer', name: 'attempt_count', default: 0 })
  attemptCount: number;

  @Column({ type: 'timestamptz', name: 'scheduled_at', nullable: true })
  @Index()
  scheduledAt: Date | null;

  @Column({ type: 'timestamptz', name: 'last_attempt_at', nullable: true })
  lastAttemptAt: Date | null;

  @Column({ type: 'text', name: 'last_error', nullable: true })
  lastError: string | null;

  @CreateDateColumn({ type: 'timestamptz', name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz', name: 'updated_at' })
  updatedAt: Date;
}


