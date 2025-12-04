import {
  AfterInsert,
  Column,
  Entity,
  Generated,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Product } from './product.entity';
import { ProductVariantCombination } from './product-variant-combination.entity';
import { ProductInventory } from './product-inventory.entity';

@Entity()
export class ProductVariant {
  @PrimaryGeneratedColumn()
  id: number;

  @ManyToOne(() => Product, (product) => product.variants, {
    onDelete: 'CASCADE',
    nullable: false,
  })
  @JoinColumn({ name: 'productId' })
  @Index('IDX_product_variant_productId')
  product: Product;

  @OneToMany(
    () => ProductVariantCombination,
    (combination) => combination.productVariant,
    {
      cascade: true,
    },
  )
  combinations: ProductVariantCombination[];

  @Column({ type: 'varchar' })
  @Generated('uuid')
  sku: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  barcode?: string;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  original_price: number;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  price: number;

  @Column({ type: 'int', default: 0 })
  stock_quantity: number;

  @Column({ type: 'text', nullable: true })
  image: string | null;

  @Column({ type: 'varchar', nullable: true })
  fid: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  @Index()
  name: string;

  @Column({ type: 'varchar', length: 20, default: 'flat' })
  discount_type: string;

  @Column({ type: 'int', default: 0 })
  discount_value: number;

  @Column({ type: 'varchar', length: 20, default: 'unit' })
  uom: string;

  @Column({ type: 'int', default: 0 })
  uom_value: number;

  @Column({ type: 'int', default: 0 })
  gst_percentage: number;

  @OneToMany(() => ProductInventory, (inventory) => inventory.product_variant, {
    cascade: true,
  })
  inventories: ProductInventory[];
}
