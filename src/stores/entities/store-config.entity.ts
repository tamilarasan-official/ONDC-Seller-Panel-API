import { Entity, OneToMany, OneToOne, PrimaryGeneratedColumn } from 'typeorm';
import { Column } from 'typeorm';
import { Store } from './store.entity';
import { StoreConfigPincode } from './store-config-pincode.entity';
import { StoreConfigZone } from './store-config-zone.entity';
import { StoreConfigProductTimings } from './store-config-product-timing.entity';

@Entity()
export class StoreConfig {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'boolean', default: false })
  is_ondc_enabled: boolean;

  @Column({ type: 'boolean', default: false })
  is_auto_invoice: boolean;

  @Column({ type: 'boolean', default: false })
  is_gst_inclusive: boolean;

  @Column({ type: 'boolean', default: false })
  is_stock_check: boolean;

  @Column({ type: 'boolean', default: false })
  is_pickup_available: boolean;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0.0 })
  minimum_purchase_amount: number;

  @Column({ type: 'integer', nullable: false })
  delivery_type: number;

  @Column({ type: 'integer', nullable: false, default: 1 })
  delivery_charge_type: number;

  @Column({ type: 'integer', nullable: false, default: 1 })
  delivery_charges_acquired_by: number;

  @Column({ type: 'varchar', length: 255, nullable: true })
  delivery_tat: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  order_preparation_time: string;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0.0 })
  order_commission_percentage: number;

  @OneToOne(() => Store, (store) => store.config, {
    onDelete: 'CASCADE',
  })
  store: Store;

  @OneToMany(
    () => StoreConfigPincode,
    (storeConfigPincode) => storeConfigPincode.config,
    {
      cascade: true,
      eager: true,
    },
  )
  pincodes: StoreConfigPincode[];

  @Column({ type: 'integer', nullable: true })
  delivery_radius: number;

  @OneToMany(
    () => StoreConfigZone,
    (storeConfigZone) => storeConfigZone.config,
    {
      cascade: true,
      eager: true,
    },
  )
  zones: StoreConfigZone[];

  @OneToMany(
    () => StoreConfigProductTimings,
    (productTimings) => productTimings.config,
    {
      cascade: true,
      eager: true,
    },
  )
  productTimings: StoreConfigProductTimings[];

  
}
