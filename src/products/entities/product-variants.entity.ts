
import { Column, Entity, Generated, JoinColumn, JoinTable, ManyToOne, OneToOne, PrimaryGeneratedColumn } from 'typeorm';
import { Product } from './product.entity';
import { Variant } from 'src/attributes/entities/variant.entity';

@Entity()
export class ProductVariant {

    @PrimaryGeneratedColumn()
    id: number;

    @ManyToOne(() => Product, (product) => product.variants, { onDelete: 'CASCADE'})
    product: Product;

    @ManyToOne(() => Variant, (variant) => variant.product_variants, { onDelete: 'CASCADE'})
    product_variant: Variant;

    @Column({ type: 'varchar'})
    @Generated('uuid')
    sku: string;

    @Column({ type: 'varchar', length: 255 })
    barcode: string;

    @Column({ type: 'decimal', precision: 10, scale: 2 })
    price: number;

    @Column({ type: 'decimal', precision: 10, scale: 2 })
    sale_price: number;

    @Column({ type: 'varchar', length: 255, nullable: true })
    image: string|null;

}