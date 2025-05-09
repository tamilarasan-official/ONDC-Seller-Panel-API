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
