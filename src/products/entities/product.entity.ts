import {
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  Entity,
  OneToOne,
  OneToMany,
  JoinColumn,
  Generated,
  Index,
} from 'typeorm';

import { Store } from 'src/stores/entities/store.entity';
import { ProductCategory } from 'src/product-categories/entities/product-category.entity';
import { ProductImage } from './product-image.entity';
import { ProductTag } from './product-tag.entity';
import { ProductManufacturer } from './product-manufacturer.entity';
import { ProductCategorizedDetail } from './product-categorized-detail.entity';
import { ProductVariant } from './product-variants.entity';
import { ProductInventory } from './product-inventory.entity';
import { ProductCustomization } from './product-customization.entity';

@Entity()
export class Product {
  @PrimaryGeneratedColumn()
  id: number;

  @ManyToOne(() => Store, (store) => store.products, {
    nullable: false,
    onDelete: 'CASCADE'
  })
  store: Store;

  @Column({ type: 'varchar', length: 255 })
  @Index()
  name: string;

  @Column({ type: 'text', nullable: true })
  short_description: string;

  @ManyToOne(() => ProductCategory, (category) => category.products, {
    lazy: true,
    nullable: false,
  })
  category: ProductCategory;

  @Column({ type: 'varchar'})
  @Generated('uuid')
  sku: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  barcode: string;

  @Column({ type: 'int', default: 0 })
  max_sale_quantity: number;

  @Column({ type: 'int', default: 0 })
  stock_quantity: number;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  original_price: number;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  price: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  discount: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  gst_percentage: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  gst_price: number;

  @Column({ type: 'boolean', default: false })
  is_gst_inclusive: boolean;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  length: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  breadth: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  height: number;

  @Column({ type: 'varchar', length: 10, default: 'cm' })
  dimension_uom: string;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  weight: number;

  @Column({ type: 'varchar', length: 10, default: 'kg' })
  weight_uom: string;

  @Column({ type: 'boolean', default: false })
  is_cancellable: boolean;

  @Column({ type: 'boolean', default: false })
  is_returnable: boolean;

  @Column({ type: 'int', default: 0 })
  return_window: number;

  @Column({ type: 'int', default: 0 })
  shipment_buffer_window: number;

  @Column({ type: 'boolean', default: false })
  status: boolean;

  @Column({ type: 'varchar', length: 20, default: 'unit' })
  uom: string;

  @Column({ type: 'text', nullable: true })
  thumbnail_image: string;

  @Column({ type: 'text', nullable: true })
  long_description: string;

  @Column({ type: 'int', nullable: false})
  sequence: number;

  @Column({ type: 'jsonb', nullable: true })
  custom_fields: object;

  @Column({ type: 'varchar', length: 255, nullable: true })
  meta_title: string;

  @Column({ type: 'text', nullable: true })
  meta_description: string;

  @Column({ type: 'text',  nullable: true })
  meta_image: string;

  @OneToMany(() => ProductImage, (image) => image.product, { cascade: true, lazy: true })
  images: ProductImage[];

  @OneToMany(() => ProductTag, (tag) => tag.product, { cascade: true, lazy: true })
  tags: ProductTag[];

  @OneToOne(() => ProductManufacturer, (manufacturer) => manufacturer.product, {
    cascade: true,
    lazy: true,
  })
  @JoinColumn({ name: 'product_manufacturer_id' })
  manufacturer: ProductManufacturer;

  @OneToOne(
    () => ProductCategorizedDetail,
    (categorizedDetail) => categorizedDetail.product,
    { cascade: true,
      lazy: true,
      onDelete: 'CASCADE',
     },
  )
  @JoinColumn({ name: 'product_categorized_detail_id'})
  categorizedDetail: ProductCategorizedDetail;

  @OneToMany(() => ProductVariant, (variant) => variant.product, {
    cascade: true,
    lazy: true,
  })
  variants: ProductVariant[];

  @OneToMany(() => ProductInventory, (inventory) => inventory.product, {
    cascade: true,
    lazy: true,
  })
  inventory: ProductInventory[];

  @OneToMany(() => ProductCustomization, (customization) => customization.product, {
    cascade: true,
    lazy: true,
  })
  customizations: ProductCustomization[];
}
