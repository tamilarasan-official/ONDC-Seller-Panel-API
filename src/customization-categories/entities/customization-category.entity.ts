import {
  Column,
  Entity,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { CustomizationCategoryConfig } from './customization-category-config.entity';
import { OneToOne, JoinColumn } from 'typeorm';
import { Product } from 'src/products/entities/product.entity';
import { ProductAddon } from 'src/products/entities/product-addon.entity';

@Entity()
export class CustomizationCategory {
  @PrimaryGeneratedColumn()
  id: number;

  @ManyToOne(() => Product, (product) => product.customization_categories, {
    onDelete: 'CASCADE',
  })
  product: Product;

  @Column({ type: 'varchar', length: 255, nullable: false })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'boolean', default: false })
  default: boolean;

  @OneToOne(
    () => CustomizationCategoryConfig,
    (config) => config.customization_category,
    {
      cascade: true,
    },
  )
  @JoinColumn({ name: 'customization_category_config_id' })
  config: CustomizationCategoryConfig;

  @OneToMany(() => ProductAddon, (addon) => addon.customization_category, {
    cascade: true,
  })
  addons: ProductAddon[];


}
