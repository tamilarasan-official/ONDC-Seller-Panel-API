import { Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from "typeorm";
import { ProductCustomization } from "./product-customization.entity";
import { CustomizationCategory } from "src/customization-categories/entities/customization-category.entity";

@Entity()
export class ProductCustomizationAddon {
    @PrimaryGeneratedColumn()
    id: number;

    @ManyToOne(() => ProductCustomization, (customization) => customization.addons,{
        onDelete: 'CASCADE'
    })
    @JoinColumn({ name: 'product_customization_id' })
    productCustomization: ProductCustomization;

    @ManyToOne(() => CustomizationCategory, {
        onDelete: 'CASCADE'
    })
    @JoinColumn({ name: 'customization_category_id' })
    customizationCategory: CustomizationCategory;

}