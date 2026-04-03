import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('catalog_tax_policy')
export class CatalogTaxPolicy {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'min_product_tax', type: 'numeric', precision: 5, scale: 2, default: 0 })
  min_product_tax: string;

  @Column({ name: 'min_seller_commission', type: 'numeric', precision: 5, scale: 2, default: 0 })
  min_seller_commission: string;

  @Column({ name: 'fixed_product_tax', type: 'boolean', default: false })
  fixed_product_tax: boolean;

  @Column({ name: 'fixed_seller_commission', type: 'boolean', default: false })
  fixed_seller_commission: boolean;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;
}
