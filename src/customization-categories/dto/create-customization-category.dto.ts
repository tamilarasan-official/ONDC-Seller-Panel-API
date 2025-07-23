import { Transform, Type } from "class-transformer";
import { IsBoolean, IsNotEmpty, IsNumber, IsOptional, IsString } from "class-validator";

export class CreateCustomizationCategoryDto {

    @IsOptional()
    @IsNumber()
    @Type(() => Number)
    product_id: number;
    
    @IsString()
    @IsNotEmpty()
    name: string;

    @IsOptional()
    @IsString()
    description: string;

    @Transform(({ value }) => value === 'true' || value === true)
    @IsBoolean()
    default: boolean;

    @IsNumber()
    @Type(() => Number)
    field_type: number;

    @IsNumber()
    @Type(() => Number)
    minimum: number;

    @IsNumber()
    @Type(() => Number)
    maximum: number;
    
    @IsOptional()
    @IsNumber()
    @Type(() => Number)
    sequence: number;

}
