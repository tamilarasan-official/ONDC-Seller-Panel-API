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

  @Column({ type: 'text', nullable: true })
  address2: string;

  @Column({ type: 'text', nullable: true })
  address3: string;

  @Column({ type: 'varchar', length: 255, nullable: false })
  city: string;

  @Column({ type: 'varchar', length: 255, nullable: false })
  state: string;

  @Column({ type: 'integer', nullable: false })
  pincode: string;

  @ManyToOne(() => Customer, (customer) => customer.shipping_address, {
    nullable: false,
    onDelete: 'CASCADE',
    eager: true,
  })
  customer: Customer;

  @OneToOne(() => Order, (order) => order.shipping_address, {
    nullable: false,
    onDelete: 'CASCADE',
    eager: true,
  })
  order: Order;

  @CreateDateColumn({ type: 'timestamp' })
  created_at: Date;

  @UpdateDateColumn({ type: 'timestamp' })
  updated_at: Date;
}
