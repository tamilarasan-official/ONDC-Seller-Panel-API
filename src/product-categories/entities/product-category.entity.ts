import { Expose } from 'class-transformer';
import { Category } from 'src/category/entities/category.entity';
import { FieldAttribute } from 'src/field-attribute/entities/field-attribute.entity';
import { Product } from 'src/products/entities/product.entity';
import { Column, Entity, OneToMany, PrimaryGeneratedColumn } from 'typeorm';
import { ManyToOne } from 'typeorm';

@Entity()
export class ProductCategory {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  description?: string;

  @ManyToOne(() => Category, (category) => category.productCategories, {
    onDelete: 'CASCADE',
    lazy: true,
  })
  category: Category;

  @ManyToOne(
    () => ProductCategory,
    (productCategory) => productCategory.children,
    { onDelete: 'CASCADE', lazy: true },
  )
  parentCategory: ProductCategory;

  @OneToMany(
    () => ProductCategory,
    (productCategory) => productCategory.parentCategory,
    { onDelete: 'CASCADE' },
  )
  children: ProductCategory[];

  @Column({
    type: 'text',
    nullable: true,
  })
  @Expose()
  icon: string;

  @Column({
    type: 'boolean',
    default: false,
  })
  status: boolean;

  @OneToMany(() => Product, (product) => product.category, {
    cascade: true,
    lazy: true,
  })
  products: Product[];

  @OneToMany(() => FieldAttribute, (fieldAttribute) => fieldAttribute.productCategory, {
    cascade: true,
    lazy: true,
  })
  fieldAttributes: FieldAttribute[];
}
