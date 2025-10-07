import {
  Column,
  CreateDateColumn,
  Entity,
  ManyToOne,
  OneToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Customer } from './customer.entity';
import { Order } from 'src/orders/entities/order.entity';

@Entity()
export class CustomerShippingAddress {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'text', nullable: false })
  address1: string;

  @Column({ type: 'text', nullable: false })
  address2: string;

  @Column({ type: 'text', nullable: false })
  address3: string;

  @Column({ type: 'varchar', length: 255, nullable: false })
  city: string;

  @Column({ type: 'varchar', length: 255, nullable: false })
  state: string;

  @Column({ type: 'varchar', length: 10, nullable: false })
  pincode: string;

  @Column({ type: 'boolean', default: false })
  is_primary: boolean;

  @ManyToOne(() => Customer, (customer) => customer.shipping_address, {
    nullable: false,
    onDelete: 'CASCADE',
  })
  customer: Customer;

  @OneToOne(() => Order, (order) => order.shipping_address, {
    nullable: false,
    onDelete: 'CASCADE',
  })
  order: Order;

  @CreateDateColumn({ type: 'timestamp' })
  created_at: Date;

  @UpdateDateColumn({ type: 'timestamp' })
  updated_at: Date;
}
