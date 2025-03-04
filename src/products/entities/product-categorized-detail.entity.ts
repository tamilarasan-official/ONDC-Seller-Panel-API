import { Product } from './product.entity'; 
import {
  PrimaryGeneratedColumn,
  Column,
  Entity,
  OneToOne,
} from 'typeorm';

@Entity()
export class ProductCategorizedDetail {
  @PrimaryGeneratedColumn()
  id: number;

  @OneToOne(() => Product, (product) => product.categorizedDetail, {
    onDelete: 'CASCADE',
  })
  product: Product;

  @Column({ type: 'date', nullable: true })
  manufacture_date: Date;

  @Column({ type: 'date', nullable: true })
  expiry_date: Date;

  // book specific details

  @Column({ type: 'varchar', length: 255, nullable: true })
  author: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  language: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  country_of_origin: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  pages: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  binding: string;

  @Column({ type: 'boolean', nullable: true, default: false })
  is_isbn_synced: boolean;

  @Column({ type: 'varchar', length: 255, nullable: true })
  isbn: string;

  // food specific details

  @Column({ type: 'varchar', length: 255, nullable: true })
  instructions: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  nutritional_information: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  additive_information: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  back_image: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  manufacturer_fssai_no: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  importer_fssai_no: string;

  @Column({ type: 'boolean', nullable: true, default: false })
  is_pre_packed: boolean;

  @Column({ type: 'boolean', nullable: true, default: false })
  is_veg: boolean;

  @Column({ type: 'varchar', length: 255, nullable: true})
  warranty: string;

  @Column({ type: 'boolean', nullable: true, default: false })
  refurbished: boolean;

  @Column({ type: 'varchar', length: 255, nullable: true})
  contact: string;

  @Column({type: 'boolean', nullable: true})
  prescription_required: boolean;

  @Column({type: 'varchar', length: 20, nullable: true})
  energy_rating: string;
}
