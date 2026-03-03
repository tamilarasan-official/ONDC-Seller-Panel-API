import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Store } from './store.entity';

/**
 * Stores Shiprocket Hyperlocal Add Pickup API response for a store.
 * One record per store; used when creating orders (pickup_id / pickup_code).
 */
@Entity('store_shiprocket_pickup')
export class StoreShiprocketPickup {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'integer', name: 'store_id', unique: true })
  @Index('UQ_store_shiprocket_pickup_store_id', { unique: true })
  storeId: number;

  /** Shiprocket pickup location ID (from addPickup response pickup_id or address.id) */
  @Column({ type: 'integer', name: 'shiprocket_pickup_id' })
  shiprocketPickupId: number;

  /** Shiprocket pickup code (e.g. TESTADI) - used in create order */
  @Column({ type: 'varchar', length: 50, name: 'shiprocket_pickup_code' })
  shiprocketPickupCode: string;

  /** Shiprocket company ID (from addPickup response address.company_id) */
  @Column({ type: 'integer', name: 'shiprocket_company_id' })
  shiprocketCompanyId: number;

  @CreateDateColumn({ type: 'timestamptz', name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz', name: 'updated_at' })
  updatedAt: Date;

  @ManyToOne(() => Store, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'store_id' })
  store: Store;
}
