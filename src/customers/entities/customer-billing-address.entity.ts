import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Customer } from './customer.entity';

@Entity()
export class CustomerBillingAddress {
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

  @Column({ type: 'varchar', length: 255, nullable: true })
  gps: string;

  @Column({ type: 'boolean', default: false })
  is_primary: boolean;

  @ManyToOne(() => Customer, (customer) => customer.billing_address, {
    nullable: false,
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'customer_id' })
  customer: Customer;

  @CreateDateColumn({ type: 'timestamp' })
  created_at: Date;

  @UpdateDateColumn({ type: 'timestamp' })
  updated_at: Date;
}
