import { Column, Entity, OneToMany, PrimaryGeneratedColumn } from 'typeorm';
import { CustomizationCategoryConfig } from './customization-category-config.entity';
import { OneToOne, JoinColumn } from 'typeorm';
import { ProductCustomization } from 'src/products/entities/product-customization.entity';

@Entity()
export class CustomizationCategory {
  @PrimaryGeneratedColumn()
  id: number;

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

  @OneToMany(
    () => ProductCustomization,
    (customization) => customization.product,
    {
      cascade: true,
    },
  )
  productCustomizations: ProductCustomization[];
}
