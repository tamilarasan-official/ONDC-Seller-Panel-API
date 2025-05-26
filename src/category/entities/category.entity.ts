import { Expose } from 'class-transformer';
import { ProductCategory } from 'src/product-categories/entities/product-category.entity';
import { FieldAttribute } from '../../field-attribute/entities/field-attribute.entity';
import {
  Column,
  Entity,
  Index,
  OneToMany,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { CategoryAttribute } from './category-attribute.entity';
import { Store } from 'src/stores/entities/store.entity';

@Entity()
export class Category {
  @PrimaryGeneratedColumn()
  @Expose()
  id: number;

  @Column({
    type: 'varchar',
    length: 255,
  })
  @Expose()
  @Index()
  name: string;

  @Column({
    type: 'text',
    nullable: true,
  })
  @Expose()
  description: string;

  @Column({
    type: 'text',
    nullable: true,
  })
  @Expose()
  icon: string;

  @OneToMany(
    () => ProductCategory,
    (productCategory) => productCategory.category,
    { cascade: true, eager: true },
  )
  productCategories: ProductCategory[];

  @OneToMany(
    () => CategoryAttribute,
    (categoryAttribute) => categoryAttribute.category,
    { cascade: true, eager: true },
  )
  attributes: CategoryAttribute[];

  @OneToMany(() => Store, (store) => store.category, { cascade: true })
  stores: Store[];

  @OneToMany(
    () => FieldAttribute,
    (fieldAttribute) => fieldAttribute.category,
    {
      cascade: true,
      eager: false,
    },
  )
  fieldAttributes: FieldAttribute[];
}
