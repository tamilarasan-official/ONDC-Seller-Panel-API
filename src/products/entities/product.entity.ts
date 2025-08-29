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
  CreateDateColumn,
  UpdateDateColumn,
  AfterInsert,
  JoinTable,
  ManyToMany,
} from 'typeorm';

import { Store } from 'src/stores/entities/store.entity';
import { ProductCategory } from 'src/product-categories/entities/product-category.entity';
import { ProductImage } from './product-image.entity';
import { ProductTag } from './product-tag.entity';
import { ProductManufacturer } from './product-manufacturer.entity';
import { ProductVariant } from './product-variants.entity';
import { ProductInventory } from './product-inventory.entity';
import { CustomizationCategory } from 'src/customization-categories/entities/customization-category.entity';
import { ProductAddon } from './product-addon.entity';
import { ProductAttribute } from './product-attribute.entity';
import { ProductAdditionalInformation } from './product-additional-information.entity';
import { User } from 'src/users/entities/user.entity';
import { StoreConfigProductTimings } from 'src/stores/entities/store-config-product-timing.entity';

@Entity()
export class Product {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'varchar', length: 50, nullable: true })
  @Index()
  fid: string;

  @ManyToOne(() => Store, (store) => store.products, {
    nullable: false,
    onDelete: 'CASCADE',
  })
  store: Store;

  @Column({ type: 'varchar', length: 255 })
  @Index()
  name: string;

  @Column({ type: 'text', nullable: true })
  short_description: string;

  @ManyToOne(() => ProductCategory, (category) => category.products, {
    nullable: false,
  })
  category: ProductCategory;

  @Column({ type: 'varchar' })
  @Generated('uuid')
  sku: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  barcode: string;

  @Column({ type: 'int', default: 0 })
  max_sale_quantity: number;

  @Column({ type: 'int', default: 0 })
  stock_quantity: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  original_price: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  price: number;

  @Column({ type: 'varchar', length: 20, default: 'flat' })
  discount_type: string;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  discount_value: number;

  @Column({ type: 'int', default: 0 })
  gst_percentage: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  gst_price: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  length: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  breadth: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  height: number;

  @Column({ type: 'varchar', length: 10, default: 'cm' })
  dimension_uom: string;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  weight?: number;

  @Column({ type: 'varchar', length: 10, nullable: true })
  weight_uom?: string;

  @Column({ type: 'boolean', default: false })
  is_cancellable: boolean;

  @Column({ type: 'boolean', default: false })
  is_returnable: boolean;

  @Column({ type: 'int', default: 0 })
  return_window: number;

  @Column({ type: 'int', default: 0 })
  shipment_buffer_window: number;

  @Column({ type: 'varchar', length: 255, nullable: true })
  brand: string;

  @Column({ type: 'boolean', default: true })
  status: boolean;

  @Column({ type: 'varchar', length: 20, default: 'unit' })
  uom: string;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  uom_value: number;

  @Column({ type: 'text', nullable: true })
  thumbnail_image: string;

  @Column({ type: 'text', nullable: true })
  long_description: string;

  @Column({ type: 'int', nullable: false })
  sequence: number;

  @Column({ type: 'jsonb', nullable: true })
  custom_fields: object;

  @Column({ type: 'boolean', default: false })
  have_variant: boolean;

  @Column({ type: 'boolean', default: false })
  is_addon_item: boolean;

  @Column({ type: 'varchar', length: 50, nullable: true })
  @Index()
  reference_code: string;

  @OneToMany(() => ProductImage, (image) => image.product, {
    cascade: true,
    eager: true,
  })
  images: ProductImage[];

  @OneToMany(() => ProductTag, (tag) => tag.product, {
    cascade: true,
    eager: true,
  })
  tags: ProductTag[];

  @OneToOne(() => ProductManufacturer, (manufacturer) => manufacturer.product, {
    cascade: true,
    eager: true,
  })
  @JoinColumn({ name: 'product_manufacturer_id' })
  manufacturer: ProductManufacturer;

  @OneToMany(() => ProductVariant, (variant) => variant.product, {
    cascade: true,
    eager: true,
  })
  variants: ProductVariant[];

  @OneToMany(() => ProductInventory, (inventory) => inventory.product, {
    cascade: true,
    eager: true,
  })
  inventories: ProductInventory[];

  @OneToMany(
    () => CustomizationCategory,
    (customizationCategory) => customizationCategory.product,
    {
      cascade: true,
      eager: true,
    },
  )
  customization_categories: CustomizationCategory[];

  @OneToMany(() => ProductAddon, (addon) => addon.product, {
    cascade: true,
    eager: true,
  })
  addons: ProductAddon[];

  @OneToMany(
    () => ProductAttribute,
    (ProductAttribute) => ProductAttribute.product,
    {
      cascade: true,
      eager: true,
    },
  )
  productAttributes: ProductAttribute[];

  @OneToOne(
    () => ProductAdditionalInformation,
    (additionalInfo) => additionalInfo.product,
    {
      cascade: true,
      nullable: true,
    },
  )
  @JoinColumn({ name: 'product_additional_information_id' })
  additional_information: ProductAdditionalInformation;

  @ManyToMany(() => StoreConfigProductTimings, {
    cascade: true,
    eager: true,
  })
  @JoinTable({
    name: 'product_config_timings', // join table name
    joinColumn: {
      name: 'product_id',
      referencedColumnName: 'id',
    },
    inverseJoinColumn: {
      name: 'timing_id',
      referencedColumnName: 'id',
    },
  })
  productConfigTimings: StoreConfigProductTimings[];

  @CreateDateColumn({ type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
  created_at: Date;

  @UpdateDateColumn({ type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
  updated_at: Date;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by' })
  created_by: User;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'updated_by' })
  updated_by?: User;

  @AfterInsert()
  async setFormatId() {
    this.fid = `${this.id}`;
  }
}
