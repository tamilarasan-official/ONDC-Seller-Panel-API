import { SubCategoryResponseDto } from "src/product-categories/dto/response/subcategory-response.dto";

export class ProductListResponseDto {
    id: number;
    name: string;
    thumbnail_image: string;
    original_price: number;
    discount_type: string;
    discount_value: number;
    price: number;
    category: SubCategoryResponseDto;
    stock: number;
    status: boolean;
    have_variant: boolean;
    variants: ProductVariantResponseDto[];
}   

export class ProductBasicResponseDto {
    id: number;
    name: string;
    thumbnail_image: string;
    original_price: number;
    price: number;
    discount_type: string;
    discount_value: number;
    stock: number;
    status: boolean;
}

export class ProductVariantResponseDto {
    id: number;
    fid: string;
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

export class ProductAddonResponseDto {
    id: number;
    fid: string;
    is_default: boolean;
    product_id: number;
    addon: productPriceResponseDto;
}

