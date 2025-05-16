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
}   

export class ProductIdResponseDto {
    id: number;
}

export class productPriceResponseDto {
    id: number;
    name: string;
    original_price: number;
    price: number;
    discount: number;
    gst_percentage: number;
    gst_price: number;
    is_gst_inclusive: boolean;
}
