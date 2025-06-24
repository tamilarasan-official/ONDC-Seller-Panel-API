import { Entity, ManyToOne, OneToMany, PrimaryGeneratedColumn } from "typeorm";
import { ProductVariant } from "./product-variants.entity";
import { Variant } from "src/attributes/entities/variant.entity";
import { Attribute } from "src/attributes/entities/attribute.entity";
import { ProductInventory } from "./product-inventory.entity";

@Entity()

export class ProductVariantCombination {
    @PrimaryGeneratedColumn()
    id: number;

    @ManyToOne(() => ProductVariant, (variant) => variant.combinations, {
        onDelete: 'CASCADE',
    })
    productVariant: ProductVariant;

    @ManyToOne(() => Variant, {
        onDelete: 'CASCADE',
    })
    variant: Variant;

    @ManyToOne(() => Attribute, {
        onDelete: 'CASCADE',
    })
    attribute: Attribute;

    @OneToMany(() => ProductInventory, (inventory) => inventory.combination)
    product_inventories: ProductInventory[];
}