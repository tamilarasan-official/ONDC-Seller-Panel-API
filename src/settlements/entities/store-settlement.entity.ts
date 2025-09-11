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

@Entity('store_settlements')
export class StoreSettlement {
  @PrimaryGeneratedColumn()
  id: number;

  @ManyToOne(() => Store, (store) => store.settlements, { onDelete: 'CASCADE' })
  store: Store;

  @Column({ type: 'decimal', precision: 12, scale: 2 })
  gross_amount: number;

  @Column({ type: 'decimal', precision: 12, scale: 2 })
  settlement_amount: number;

  @Column({ type: 'varchar', length: 50 })
  settlement_status: string;

  @OneToMany(() => StoreSettlementDetail, (detail) => detail.settlement)
  details: StoreSettlementDetail[];

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
