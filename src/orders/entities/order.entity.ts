import { Store } from 'src/stores/entities/store.entity';
import {
  Column,
  CreateDateColumn,
  Entity,
  Generated,
  JoinColumn,
  ManyToOne,
  OneToMany,
  OneToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { OrderItem } from './order-item.entity';
import { CustomerShippingAddress } from 'src/customers/entities/customer-shipping-address.entity';
import { Customer } from 'src/customers/entities/customer.entity';
import { Invoice } from 'src/invoices/entities/invoice.entity';
import { AuditLog } from 'src/audit-logs/entities/audit-log.entity';

@Entity()
export class Order {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'varchar', unique: true })
  order_code: string;

  @ManyToOne(() => Store, (store) => store.orders, {
    nullable: false,
    onDelete: 'CASCADE',
  })
  store: Store;

  @Column({ type: 'jsonb', nullable: false })
  store_data: {
    id: number;
    name: string;
    logo: string | null;
    gst_no: string | null;
    fssai_no: string | null;
    address: any;
    gst_inclusive: boolean;
  };

  @ManyToOne(() => Customer, (customer) => customer.orders, {
    nullable: false,
    onDelete: 'CASCADE',
  })
  customer: Customer;

  @OneToMany(() => OrderItem, (orderItem) => orderItem.order, {
    cascade: true,
  })
  order_items: OrderItem[];

  @Column({ type: 'varchar', length: 255, nullable: false })
  order_through: string;

  @Column({ type: 'varchar', length: 255, nullable: false })
  delivery_type: string;

  @Column({ type: 'varchar', length: 255, nullable: false })
  payment_method: string;

  @Column({ type: 'varchar', length: 255, nullable: false })
  payment_status: string;

  @Column({ type: 'varchar', length: 255, nullable: false })
  status: string;

  @Column({ type: 'varchar', length: 255, nullable: false })
  external_order_id: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  preparation_time: string;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: false })
  tax_amount: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: false })
  discount_amount: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: false })
  sub_total: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: false })
  shipping_charge: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: false, default: 0 })
  platform_fee: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: false, default: 0 })
  delivery_fee_tax: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: false, default: 0 })
  platform_fee_tax: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: false, default: 0 })
  tip_amount: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: false })
  cgst: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: false })
  sgst: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: false })
  igst: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: false })
  total_amount: number;

  @Column({ type: 'text', nullable: true })
  instructions: string;

  @ManyToOne(() => CustomerShippingAddress, {
    nullable: false,
    onDelete: 'RESTRICT', // Prevent address deletion if used in orders
  })
  @JoinColumn({ name: 'shipping_address_id' })
  shipping_address: CustomerShippingAddress;

  // Address snapshots - preserve exact address data at order time
  @Column({ type: 'jsonb', nullable: false })
  billing_address_snapshot: {
    name: string;
    email: string;
    phone: string;
    address1: string;
    address2: string;
    address3: string;
    city: string;
    state: string;
    pincode: string;
    gps: string;
  };

  @Column({ type: 'jsonb', nullable: false })
  shipping_address_snapshot: {
    name: string;
    email: string;
    phone: string;
    address1: string;
    address2: string;
    address3: string;
    city: string;
    state: string;
    pincode: string;
    gps: string;
  };

  @OneToMany(() => Invoice, (invoice) => invoice.order, {
    cascade: true,
  })
  invoices: Invoice[];

  @OneToMany(() => AuditLog, (timeline) => timeline.order, {
    cascade: true,
  })
  timeline: AuditLog[];

  // Payment Information
  @Column({ type: 'varchar', length: 255, nullable: true })
  transaction_id: string;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  transaction_amount: number;

  @Column({ type: 'varchar', length: 10, nullable: true })
  currency: string;

  @Column({ type: 'varchar', length: 20, nullable: true })
  collected_by: 'buyer' | 'seller';

  // ONDC Buyer App Settlement Configuration
  @Column({ type: 'jsonb', nullable: true })
  buyer_app_settlement_config: {
    buyer_app_finder_fee_type: string;
    buyer_app_finder_fee_amount: string;
    settlement_basis: string;
    settlement_window: string;
    withholding_amount?: string;
    platform_fee?: string;
    platform_fee_tax?: string;
    platform_percent?: string;
    buyer_app_charges?: number;
    settlement_amount?: string;
    settlement_done_by?: string;
    buyer_app_charges_tax?: number;
    payment_gateway_charges?: string;
    total_buyer_app_charges?: number;
    payment_gateway_charges_percent?: string;
  };

  @CreateDateColumn({ type: 'timestamp' })
  created_at: Date;

  @UpdateDateColumn({ type: 'timestamp' })
  updated_at: Date;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: false })
  total_gross_amount: number;
}
