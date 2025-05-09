import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  OneToMany,
  OneToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { CustomerBillingAddress } from './customer-billing-address.entity';
import { CustomerShippingAddress } from './customer-shipping-address.entity';
import { Order } from 'src/orders/entities/order.entity';

@Entity()
export class Customer {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'varchar', length: 255, nullable: false })
  @Index()
  name: string;

  @Column({ type: 'varchar', length: 255, nullable: false })
  email: string;

  @Column({ type: 'varchar', length: 15, nullable: false })
  phone: string;

  @OneToMany(() => Order, (order) => order.customer, {
    cascade: true,
    eager: true,
  })
  orders: Order[];

  @OneToOne(
    () => CustomerBillingAddress,
    (billingAddress) => billingAddress.customer,
    {
      cascade: true,
      eager: true,
    },
  )
  @JoinColumn({ name: 'billing_address_id' })
  billing_address: CustomerBillingAddress;

  @OneToMany(
    () => CustomerShippingAddress,
    (shippingAddress) => shippingAddress.customer,
    {
      cascade: true,
      eager: true,
    },
  )
  shipping_address: CustomerShippingAddress[];

  @CreateDateColumn({ type: 'timestamp' })
  created_at: Date;

  @UpdateDateColumn({ type: 'timestamp' })
  updated_at: Date;
}
