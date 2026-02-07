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

export enum PaymentStatus {
  PENDING = 'pending',
  PAID = 'paid',
  REFUNDED = 'refunded',
  PARTIALLY_REFUNDED = 'partially_refunded',
}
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

  @Column({ type: 'varchar', length: 255, nullable: true })
  cancel_reason_text: string;

  @Column({ type: 'varchar', length: 191, nullable: true })
  external_reference_value: string;

  @Column({ type: 'boolean', nullable: true })
  is_from_buyer: boolean;

  @Column({ type: 'varchar', nullable: true })
  tracking_id: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  preparation_time: string;

  // Order-level charges (stored for audit trail and performance)
  // These are calculated at invoice creation based on Approach 1 logic
  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: false, default: 0 })
  shipping_charge: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: false, default: 0 })
  tip_amount: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: false, default: 0 })
  delivery_fee_tax: number;

  // Delivery partner fields
  @Column({ type: 'varchar', length: 255, nullable: true })
  delivery_reference_id: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  pickup_code: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  delivery_code: string;

  @Column({ type: 'jsonb', nullable: true })
  agent_details: {
    name?: string;
    phone?: string;
    vehicle_number?: string;
    eta?: string;
    photo?: string;
  };

  @Column({
    type: 'enum',
    enum: PaymentStatus,
    default: PaymentStatus.PENDING,
  })
  payment_status: PaymentStatus;

  @Column({ type: 'jsonb', nullable: true })
  refund_details: {
    method?: 'upi' | 'wallet' | 'payment gateway';
    transaction_id?: string;
    arn_rrn?: string;        // Acquirer Reference Number (card) (or) Retrieval Reference Number (UPI / bank)
    amount?: number;
    paid_at?: Date;
    paid_by?: string;
  };

  @CreateDateColumn({ type: 'timestamp' })
  created_at: Date;

  @UpdateDateColumn({ type: 'timestamp' })
  updated_at: Date;
}
