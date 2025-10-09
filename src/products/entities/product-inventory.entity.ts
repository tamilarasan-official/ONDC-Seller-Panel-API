import {
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Product } from './product.entity';
import { ProductAddon } from './product-addon.entity';
import { ProductVariant } from './product-variants.entity';

@Entity()
export class ProductInventory {
  @PrimaryGeneratedColumn()
  id: number;

  @ManyToOne(() => Product, (product) => product.inventories, {
    onDelete: 'CASCADE',
  })
  product: Product;

  @ManyToOne(
    () => ProductVariant,
    (productVariant) => productVariant.inventories,
    {
      onDelete: 'CASCADE',
    },
  )
  product_variant: ProductVariant;

  @ManyToOne(() => ProductAddon, (productAddon) => productAddon.inventories, {
    onDelete: 'CASCADE',
  })
  product_addon: ProductAddon;

  @Column({ type: 'int', default: 0 })
  quantity: number;
}
