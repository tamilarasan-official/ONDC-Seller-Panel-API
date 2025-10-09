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

  @Column({ type: 'varchar', length: 255, nullable: true })
  display_name?: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  email?: string;

  @Column({ type: 'varchar', length: 15, nullable: false })
  phone: string;

  @OneToMany(() => Order, (order) => order.customer, {
    cascade: ['insert', 'update'],
  })
  orders: Order[];

  @OneToMany(
    () => CustomerBillingAddress,
    (billingAddress) => billingAddress.customer,
    {
      cascade: ['insert', 'update'],
    },
  )
  billing_address: CustomerBillingAddress[];

  @OneToMany(
    () => CustomerShippingAddress,
    (shippingAddress) => shippingAddress.customer,
    {
      cascade: ['insert', 'update'],
    },
  )
  shipping_address: CustomerShippingAddress[];

  @CreateDateColumn({ type: 'timestamp' })
  created_at: Date;

  @UpdateDateColumn({ type: 'timestamp' })
  updated_at: Date;
}
