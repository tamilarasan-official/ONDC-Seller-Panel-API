import { Entity, ManyToOne, PrimaryGeneratedColumn } from "typeorm";
import { Product } from "./product.entity";
import { Attribute } from "src/attributes/entities/attribute.entity";
import { Variant } from "src/attributes/entities/variant.entity";

@Entity()
export class ProductAttribute {
    @PrimaryGeneratedColumn()
    id: number; 

    @ManyToOne(() => Product, (product) => product.productAttributes, {
        onDelete: 'CASCADE'
    })
    product: Product;

    @ManyToOne(() => Attribute, {
        onDelete: 'CASCADE'
    })
    attribute: Attribute;

    @ManyToOne(() => Variant, {
        onDelete: 'CASCADE'
    })
    variant: Variant;



}