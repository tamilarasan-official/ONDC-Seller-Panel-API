import {
  Entity,
  PrimaryGeneratedColumn,
  ManyToOne,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Unique,
} from 'typeorm';
import { StoreSettlement } from './store-settlement.entity';
import { Store } from 'src/stores/entities/store.entity';
import { Order } from 'src/orders/entities/order.entity';

@Entity('store_settlement_details')
@Unique(['settlement', 'order'])
export class StoreSettlementDetail {
  @PrimaryGeneratedColumn()
  id: number;

  @ManyToOne(() => StoreSettlement, (settlement) => settlement.details, { onDelete: 'CASCADE' })
  settlement: StoreSettlement;

  @ManyToOne(() => Store, { onDelete: 'CASCADE' })
  store: Store;

  @ManyToOne(() => Order, { onDelete: 'CASCADE' })
  order: Order;

  @Column({ type: 'decimal', precision: 12, scale: 2 })
  settle_amount: number;

  @Column({ type: 'varchar', length: 50 })
  settlement_type: string; // e.g., 'Auto' | 'Manual'

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
