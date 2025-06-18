
import {
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Product } from './product.entity';
import { Variant } from 'src/attributes/entities/variant.entity';
import { ProductVariantCombination } from './product-variant-combination.entity';
import { ProductCustomization } from './product-customization.entity';

@Entity()
export class ProductInventory {
  @PrimaryGeneratedColumn()
  id: number;

  @ManyToOne(() => Product, (product) => product.inventory, {
    onDelete: 'CASCADE',
  })
  product: Product;

  @ManyToOne(() => Variant, (variant) => variant.product_inventories, {
    onDelete: 'CASCADE',
  })
  product_inventory: Variant;

  @ManyToOne(() => ProductVariantCombination, (ProductVariantCombination) => ProductVariantCombination.product_inventories, {
    onDelete: 'CASCADE'
  })
  combination: ProductVariantCombination;

  @ManyToOne(() => ProductCustomization, (ProductCustomization) => ProductCustomization.inventory, {
    onDelete: 'CASCADE'
  })
  customization: ProductCustomization;

  @Column({ type: 'int', default: 0 })
  quantity: number;
}
