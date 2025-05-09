import { Entity, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { Category } from './category.entity';
import { Attribute } from 'src/attributes/entities/attribute.entity';

@Entity()
export class CategoryAttribute {
  @PrimaryGeneratedColumn()
  id: number;

  @ManyToOne(() => Category, (category) => category.attributes, {
    onDelete: 'CASCADE',
    lazy: true,
  })
  category: Category;

  @ManyToOne(() => Attribute, (attribute) => attribute.categoryAttributes, {
    onDelete: 'CASCADE',
    lazy: true,
  })
  attribute: Attribute;
}
