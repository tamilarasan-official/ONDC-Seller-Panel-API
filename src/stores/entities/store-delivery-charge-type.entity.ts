import {
  Column,
  Entity,
  ManyToOne,
  OneToMany,
  OneToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Store } from './store.entity';
import { StoreDeliveryCharge } from './store-delivery-charge.entity';

@Entity()
export class StoreDeliveryChargeType {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'integer', nullable: false })
  delivery_charge_type_id: number;

  @OneToOne(() => Store, (store) => store.deliveryType, {
    onDelete: 'CASCADE',
  })
  store: Store;

  @Column({ type: 'boolean', nullable: false, default: false })
  is_threshold: boolean;

  @Column({ type: 'decimal', nullable: true, precision: 10, scale: 2 })
  threshold_amount: number;

  @OneToMany(
    () => StoreDeliveryCharge,
    (storeDeliveryCharge) => storeDeliveryCharge.deliveryChargeType,
    { cascade: true },
  )
  deliveryCharges: StoreDeliveryCharge[];
}
