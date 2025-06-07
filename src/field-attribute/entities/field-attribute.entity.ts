import { Category } from 'src/category/entities/category.entity';
import { ProductCategory } from 'src/product-categories/entities/product-category.entity';
import { Product } from 'src/products/entities/product.entity';
import { Column, Entity, Index, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';

@Entity()
export class FieldAttribute {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'varchar', length: 50, nullable: false })
  field_name: string;

  @Column({ type: 'varchar', length: 50, nullable: false })
  field_key: string;

  @Column({ type: 'integer', nullable: false })
  type: number;

  @Column({ type: 'json', nullable: true })
  options: Record<string, any>;

  @Column({ type: 'boolean', nullable: false, default: true })
  is_mandatory: boolean;

  @Column({ type: 'boolean', nullable: false, default: true })
  @Index()
  status: boolean;

  @Column({ type: 'integer', nullable: true })
  order: number;

  @Column({ type: 'integer', nullable: true })
  parent_id: number;

  @ManyToOne(
    () => Category,
    (category) => category.fieldAttributes,
    {
      onDelete: 'CASCADE',
      nullable: false
    },
  )
  category: Category;

  @ManyToOne(
    () => ProductCategory,
    (productCategory) => productCategory.fieldAttributes,
    {
      onDelete: 'CASCADE',
      nullable: true
    },
  )
  productCategory: ProductCategory;
}
