import { Entity, ManyToOne, PrimaryGeneratedColumn } from "typeorm";
import { ProductCategory } from "./product-category.entity";
import { Attribute } from "src/attributes/entities/attribute.entity";

@Entity()
export class ProductCategoryAttribute {
    
    @PrimaryGeneratedColumn()
    id: number;

    @ManyToOne(() => ProductCategory, (productCategory) => productCategory.attributes, {
        onDelete: 'CASCADE',
    })
    productCategory: ProductCategory;

    @ManyToOne(() => Attribute, {
        onDelete: 'CASCADE',
    })
    attribute: Attribute;

}