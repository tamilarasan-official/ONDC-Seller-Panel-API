import {
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  Entity,
  OneToOne,
} from 'typeorm';
import { Product } from './product.entity';

@Entity()
export class ProductManufacturer {
  @PrimaryGeneratedColumn()
  id: number;

  @OneToOne(() => Product, (product) => product.manufacturer, {
    onDelete: 'CASCADE',
  })
  product: Product;

  @Column({ type: 'varchar', length: 255 })
  name: string;
}
