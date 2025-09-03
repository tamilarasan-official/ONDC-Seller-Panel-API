import {
  Column,
  Entity,
  Index,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Variant } from './variant.entity';
import { CategoryAttribute } from 'src/category/entities/category-attribute.entity';
import { Store } from 'src/stores/entities/store.entity';

@Entity()
export class Attribute {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'varchar', length: 255, nullable: false })
  @Index()
  name: string;

  @Column({ type: 'varchar', length: 255, nullable: false })
  display_name: string;

  @Column({ type: 'integer', nullable: false })
  type: number;

  @Column({ type: 'boolean', nullable: false, default: false })
  status: boolean;

  @OneToMany(() => Variant, (variant) => variant.attribute, {
    cascade: true,
    eager: true,
  })
  variants: Variant[];

  @OneToMany(
    () => CategoryAttribute,
    (categoryAttribute) => categoryAttribute.attribute,
    {
      cascade: true,
      eager: true,
    },
  )
  categoryAttributes: CategoryAttribute[];

  @ManyToOne(() => Store, (store) => store.attributes, {
    onDelete: 'CASCADE',
    nullable: true,
  })
  store: Store;
}
