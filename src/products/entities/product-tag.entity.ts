import {
    PrimaryGeneratedColumn,
    Column,
    ManyToOne,
    JoinColumn,
    Entity
  } from 'typeorm';
import { Product } from './product.entity';

  @Entity()
export class ProductTag {

    @PrimaryGeneratedColumn()
    id: number;

    @ManyToOne(() => Product, (product) => product.tags, { onDelete: 'CASCADE'})
    product: Product;

    @Column({ type: 'varchar', length: 255 })
    name: string;

}