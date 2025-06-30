import {
  Column,
  Entity,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Product } from './product.entity';
import { ProductInventory } from './product-inventory.entity';
import { CustomizationCategory } from 'src/customization-categories/entities/customization-category.entity';

@Entity()
export class ProductAddon {
  @PrimaryGeneratedColumn()
  id: number;

  @ManyToOne(
    () => CustomizationCategory,
    (customizationCategory) => customizationCategory.addons,
    {
      onDelete: 'CASCADE',
    },
  )
  customization_category: CustomizationCategory;

  @ManyToOne(() => Product, (product) => product.addons, {
    onDelete: 'CASCADE',
  })
  product: Product;

  @ManyToOne(() => Product, {
    onDelete: 'CASCADE',
  })
  addon: Product;

  @Column({ type: 'boolean', default: false })
  is_default: boolean;

  @OneToMany(() => ProductInventory, (inventory) => inventory.product_addon, {
    cascade: true,
    eager: true,
  })
  inventories: ProductInventory[];
}
