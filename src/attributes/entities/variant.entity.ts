import { Column, Entity, Index, ManyToOne, OneToMany, PrimaryGeneratedColumn } from 'typeorm';
import { Attribute } from './attribute.entity';
import { ProductInventory } from 'src/products/entities/product-inventory.entity';
import { ProductVariant } from 'src/products/entities/product-variants.entity';

@Entity()
export class Variant {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'varchar', length: 255, nullable: false })
  @Index()
  name: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  @Index()
  label: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  value: string;

  @ManyToOne(() => Attribute, (attribute) => attribute.variants, {
    onDelete: 'CASCADE',
  })
  attribute: Attribute;

  @OneToMany(
    () => ProductInventory,
    (inventory) => inventory.product_inventory,
    { cascade: true, eager: true },
  )
  product_inventories: ProductInventory;
}
