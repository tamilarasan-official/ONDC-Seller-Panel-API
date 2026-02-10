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

  @Column({ type: 'varchar', length: 100, nullable: true, unique: true })
  settlement_id: string;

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

  @Column({ type: 'varchar', length: 100, nullable: true, unique: true })
  settlement_id: string; // Format: {ORG_CODE}-{YYYYMMDD}-{SEQ}

  @OneToMany(() => StoreSettlementDetail, (detail) => detail.settlement)
  details: StoreSettlementDetail[];

  @Column({ type: 'varchar', length: 100, nullable: true })
  created_by: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  updated_by: string;
  
  // Settlement payment details - populated when marking as settled
  // Bank details are accessed via store.bankDetail relationship
  @Column({ type: 'varchar', length: 100, nullable: true })
  settlement_reference_id: string;

  @Column({ type: 'varchar', length: 20, nullable: true })
  payment_mode: string; // NEFT, RTGS, IMPS, UPI

  @Column({ type: 'timestamp', nullable: true })
  settled_at: Date;
  
  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
