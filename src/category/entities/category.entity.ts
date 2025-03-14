import { Expose } from "class-transformer";
import { ProductCategory } from "src/product-categories/entities/product-category.entity";
import {FieldAttribute} from "../../field-attribute/entities/field-attribute.entity"
import { Column, Entity, OneToMany, PrimaryGeneratedColumn } from "typeorm";
import { CategoryAttribute } from "./category-attribute.entity";

@Entity()
export class Category {
    @PrimaryGeneratedColumn()
    @Expose()
    id: number

    @Column({
        type: 'varchar', length: 255
    })
    @Expose()
    name: string;

    @Column({
        type: 'text', nullable: true
    })
    @Expose()
    description: string;

    @Column({
        type: 'varchar', length: 255, nullable: true
    })
    @Expose()
    icon: string;

    @OneToMany(() => ProductCategory, productCategory => productCategory.category, { cascade: true, eager: true})
    productCategories: ProductCategory[];

    @OneToMany(() => CategoryAttribute, categoryAttribute => categoryAttribute.category, { cascade: true, eager: true})
    categoryAttributes: CategoryAttribute[];
}
