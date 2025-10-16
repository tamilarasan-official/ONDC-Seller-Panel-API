import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  CreateDateColumn,
  UpdateDateColumn,
  OneToMany,
} from 'typeorm';
import { Store } from 'src/stores/entities/store.entity';
import { StoreSettlementDetail } from './store-settlement-details.entity';

@Entity('store_settlement')
export class StoreSettlement {
  @PrimaryGeneratedColumn()
  id: number;

  @ManyToOne(() => Store, (store) => store.settlements, { onDelete: 'CASCADE' })
  store: Store;

  @Column({ type: 'decimal', precision: 12, scale: 2 })
  gross_amount: number;

  @Column({ type: 'decimal', precision: 12, scale: 2 })
  settlement_amount: number;

  @Column({ type: 'varchar', length: 50, default: 'draft' })
  settlement_status: string;

  @Column({ type: 'varchar', length: 50 })
  settlement_type: string; // e.g., 'Auto' | 'Manual'

  @OneToMany(() => StoreSettlementDetail, (detail) => detail.settlement)
  details: StoreSettlementDetail[];

  @Column({ type: 'varchar', length: 100, nullable: true })
  created_by: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  updated_by: string;
  
  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
