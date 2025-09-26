import { Order } from 'src/orders/entities/order.entity';
import {
  Column,
  CreateDateColumn,
  Entity,
  Generated,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { InvoiceItem } from './invoice-item.entity';
import { OrderCancelReason } from 'src/order-cancel-reasons/entities/order-cancel-reason.entity';

@Entity()
export class Invoice {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'varchar' })
  @Generated('uuid')
  code: string;

  @Column({ type: 'enum', enum: ['bill', 'cancel', 'return'], default: 'bill' })
  type: 'bill' | 'cancel' | 'return';

  @Column({ type: 'varchar', length: 255, nullable: false })
  status: string;

  @ManyToOne(() => Order, (order) => order.invoices, {
    nullable: false,
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'order_id' })
  order: Order;

  @OneToMany(() => InvoiceItem, (invoiceItem) => invoiceItem.invoice, {
    cascade: true,
    eager: true,
  })
  invoice_items: InvoiceItem[];

  @ManyToOne(() => OrderCancelReason, {
    nullable: true,
    onDelete: 'SET NULL',
  })
  @JoinColumn({ name: 'cancel_reason_id' })
  cancel_reason: OrderCancelReason;

  @Column({ type: 'varchar', length: 191, nullable: true })
  external_reference_value: string;

  @Column({ type: 'boolean', nullable: true })
  is_from_buyer: boolean;

  @Column({ type: 'varchar', nullable: true })
  tracking_id: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  preparation_time: string;

  @CreateDateColumn({ type: 'timestamp' })
  created_at: Date;

  @UpdateDateColumn({ type: 'timestamp' })
  updated_at: Date;
}
