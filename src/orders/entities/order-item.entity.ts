import {
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  RelationId,
} from 'typeorm';
import { Order } from './order.entity';
import { Product } from 'src/products/entities/product.entity';
import { ProductVariant } from 'src/products/entities/product-variants.entity';
import { ProductAddon } from 'src/products/entities/product-addon.entity';

@Entity()
export class OrderItem {
  @PrimaryGeneratedColumn()
  id: number;

  @ManyToOne(() => Order, (order) => order.order_items, {
    nullable: false,
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'order_id' })
  order: Order;

  @ManyToOne(() => Product, {
    nullable: true,
    onDelete: 'SET NULL',
  })
  @JoinColumn({ name: 'product_id' })
  product?: Product;

  @RelationId((item: OrderItem) => item.product)
  product_id: number | null;

  @ManyToOne(() => ProductVariant, {
    nullable: true,
    onDelete: 'SET NULL',
  })
  @JoinColumn({ name: 'product_variant_id' })
  product_variant?: ProductVariant;

  @ManyToOne(() => ProductAddon, {
    nullable: true,
    onDelete: 'SET NULL',
  })
  @JoinColumn({ name: 'product_addon_id' })
  product_addon?: ProductAddon;

  @Column({ type: 'varchar', length: 255, nullable: true })
  fid: string;

  @Column({ type: 'text', nullable: true })
  product_image?: string;

  @Column({ type: 'varchar', length: 255 })
  product_name: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  product_type: string;

  @Column({ type: 'integer', nullable: false })
  quantity: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: false })
  original_price: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: false })
  price: number;

  @Column({ type: 'varchar', length: 20, nullable: false })
  discount_type: string;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: false })
  discount_value: number;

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

  @Column({ type: 'integer', default: 0 })
  return_window: number;

  @Column({ type: 'boolean', default: false })
  is_returnable: boolean;

  @Column({ type: 'boolean', default: false })
  is_cancellable: boolean;
}
