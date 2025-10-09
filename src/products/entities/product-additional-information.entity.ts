import { Entity, OneToOne, PrimaryGeneratedColumn } from 'typeorm';
import { Product } from './product.entity';
import { Column } from 'typeorm';
import { FoodType } from 'src/config/constants';

@Entity()
export class ProductAdditionalInformation {
  @PrimaryGeneratedColumn()
  id: number;

  @OneToOne(() => Product, (product) => product.additional_information)
  product: Product;

  @Column({
    type: 'enum',
    enum: ['veg', 'non-veg', 'egg'],
    default: 'veg',
  })
  food_type: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  serving_info: string;

  @Column({ type: 'jsonb', nullable: true })
  tags: string[];

  @Column({ type: 'jsonb', nullable: true })
  spice_levels: string[];

  @Column({ type: 'jsonb', nullable: true })
  frosting: string[];

  @Column({ type: 'jsonb', nullable: true })
  nutritional_info: object;
}
