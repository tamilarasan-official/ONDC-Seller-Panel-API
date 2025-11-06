import { IsInt, IsOptional, IsString, IsEnum, IsArray, IsObject, Min, Max } from 'class-validator';
import { ReviewStatus } from '../entities/review.entity';

export class CreateReviewDto {
    @IsOptional()
    @IsString()
    order_id?: string;

    @IsOptional()
    @IsInt()
    store_id?: number;

    @IsOptional()
    @IsObject({ each: true })
    food_quality?: Array<{
        product_id: number;
        rating: number;
        review: string;
        media_urls?: string[];
    }>;

    @IsString()
    user_phone: string;

    @IsInt()
    @Min(1)
    @Max(5)
    rating: number;

    @IsOptional()
    @IsString()
    title?: string;

    @IsOptional()
    @IsString()
    comments?: string;

    @IsOptional()
    @IsEnum(['visible', 'hidden', 'flagged'])
    status?: ReviewStatus;

    @IsOptional()
    @IsObject()
    aspects?: Record<string, number>;
}

export class ReviewFilterDto {
    @IsOptional()
    @IsInt()
    store_id?: number;

    @IsOptional()
    @IsInt()
    product_id?: number;

    @IsOptional()
    @IsString()
    user_phone?: string;

    @IsOptional()
    @IsEnum(['visible', 'hidden', 'flagged'])
    status?: ReviewStatus;

    @IsOptional()
    @IsInt()
    page?: number;

    @IsOptional()
    @IsInt()
    limit?: number;
}

