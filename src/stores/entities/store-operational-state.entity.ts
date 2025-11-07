import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
} from 'typeorm';
import { Store } from './store.entity';

@Entity('store_operational_state')
export class StoreOperationalState {
  @PrimaryColumn({ type: 'integer', name: 'store_id' })
  storeId: number;

  @Column({ type: 'text', nullable: false })
  @Index()
  effective_status: 'OPEN' | 'TEMP_CLOSED' | 'CLOSED_BY_SCHEDULE' | 'CLOSED';

  @Column({ type: 'timestamptz', nullable: true })
  @Index()
  next_change_at: Date | null;

  @CreateDateColumn({ type: 'timestamptz', name: 'computed_at' })
  computedAt: Date;

  @ManyToOne(() => Store, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'store_id' })
  store: Store;
}

