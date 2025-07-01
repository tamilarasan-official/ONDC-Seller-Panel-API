import { CustomizationCategoryResponseDto } from "src/customization-categories/dto/response/customization-category-response.dto";
import { SubCategoryResponseDto } from "src/product-categories/dto/response/subcategory-response.dto";

export class ProductListResponseDto {
    id: number;
    name: string;
    thumbnail_image: string;
    original_price: number;
    price: number;
    category: SubCategoryResponseDto;
    stock: number;
    status: boolean;
    have_variant: boolean;
    variants: ProductVariantResponseDto[];
}   

export class ProductVariantResponseDto {
    id: number;
    format_id: string;
    name: string;
    image: string;
    original_price: number;
    price: number;
    stock: number;
    status: boolean;
}

export class ProductIdResponseDto {
    id: number;
}

export class productPriceResponseDto {
    id: number;
    name: string;
    original_price: number;
    price: number;
    discount_type: string;
    discount_value: number;
    gst_percentage: number;
    gst_price: number;
}

export class ProductCustomizationAddonResponseDto {
    id: number;
    customization_category: CustomizationCategoryResponseDto;
}

export class ProductCustomizationResponseDto {
    id: number;
    product_id: ProductIdResponseDto;
    customization_category: CustomizationCategoryResponseDto;
    name: string;
    description: string;
    image: string;
    stock: number;
    original_price: number;
    price: number;
    gst_percentage: number;
    is_veg: boolean;
    default: boolean;
    addons: ProductCustomizationAddonResponseDto[]

}
