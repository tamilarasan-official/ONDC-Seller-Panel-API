import { Column, Entity, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { Product } from './product.entity';
import { CustomizationCategory } from 'src/customization-categories/entities/customization-category.entity';

@Entity()
export class ProductCustomization {
  @PrimaryGeneratedColumn()
  id: number;

  @ManyToOne(() => Product, (product) => product.customizations, {
    onDelete: 'CASCADE',
  })
  product: Product;

  @ManyToOne(
    () => CustomizationCategory,
    (category) => category.productCustomizations,
    {
      onDelete: 'CASCADE',
    },
  )
  customizationCategory: CustomizationCategory;

  @Column({ type: 'varchar', length: 255, nullable: false })
  name: string;

  @Column({ type: 'text', nullable: true })
  description?: string;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  price: number;

  @Column({ type: 'int',  default: 1, nullable: false })
  stock: number;

  @Column({ type: 'boolean', default: false})
  is_veg: boolean;

  @Column({ type: 'varchar', length: 255, nullable: true})
  image?: string;

  @Column({ type: 'boolean', default: false})
  default: boolean;

}
