import { Column, Entity, JoinColumn, ManyToOne, OneToMany, PrimaryGeneratedColumn } from 'typeorm';
import { Order } from './order.entity';
import { Product } from 'src/products/entities/product.entity';
import { InvoiceItem } from 'src/invoices/entities/invoice-item.entity';

@Entity()
export class OrderDetail {
  @PrimaryGeneratedColumn()
  id: number;

  @ManyToOne(() => Order, (order) => order.order_details, {
    nullable: false,
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'order_id' })
  order: Order;

  @ManyToOne(() => Product, {
    nullable: false,
    onDelete: 'CASCADE',
    eager: false,
  })
  @JoinColumn({ name: 'product_id' })
  product: Product;

  @Column({ type: 'varchar', length: 255 })
  product_name: string;

  @Column({ type: 'integer', nullable: false })
  quantity: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: false })
  original_price: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: false })
  price: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: false })
  discount: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: false })
  gst_price: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: false })
  gst_percentage: number;

  @Column({ type: 'boolean', default: false })
  is_gst_inclusive: boolean;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  total_price: number;

  @Column({ type: 'integer', default: 0 })
  billed_quantity: number;

  @Column({ type: 'integer', default: 0 })
  cancelled_quantity: number;

  @Column({ type: 'integer', default: 0 })
  returned_quantity: number;

  @OneToMany(() => InvoiceItem, (invoiceItem) => invoiceItem.order_item, {
    cascade: true,
    eager: true,
  })
  invoice_items: InvoiceItem[];
}
