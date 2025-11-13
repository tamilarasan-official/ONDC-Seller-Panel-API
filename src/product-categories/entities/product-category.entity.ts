import { Expose } from 'class-transformer';
import { Category } from 'src/category/entities/category.entity';
import { FieldAttribute } from 'src/field-attribute/entities/field-attribute.entity';
import { Product } from 'src/products/entities/product.entity';
import { Column, Entity, OneToMany, PrimaryGeneratedColumn, RelationId, ManyToOne } from 'typeorm';
import { ProductCategoryAttribute } from './product-category-attribute.entity';
import { Store } from 'src/stores/entities/store.entity';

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
  })
  category: Category;

  @ManyToOne(
    () => ProductCategory,
    (productCategory) => productCategory.children,
    { onDelete: 'CASCADE' },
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
  })
  products: Product[];

  @OneToMany(
    () => FieldAttribute,
    (fieldAttribute) => fieldAttribute.productCategory,
    {
      cascade: true,
      eager: true,
    },
  )
  fieldAttributes: FieldAttribute[];

  @OneToMany(
    () => ProductCategoryAttribute,
    (productCategoryAttribute) => productCategoryAttribute.productCategory,
    {
      cascade: true,
      eager: true,
    },
  )
  attributes: ProductCategoryAttribute[];

  @ManyToOne(() => Store, (store) => store.productCategories, {
    onDelete: 'CASCADE',
    nullable: true,
  })
  store?: Store;

  @RelationId((productCategory: ProductCategory) => productCategory.store)
  storeId?: number | null;

  @Column({ type: 'int', default: 0, nullable: false })
  sequence: number;
}
