import { Type } from 'class-transformer';
import {
  IsNumber,
  IsOptional,
  IsString,
  ValidateNested,
  IsArray,
} from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class ProductVariantCombinationDto {
  @IsNumber()
  @Type(() => Number)
  variant_id: number;

  @IsNumber()
  @Type(() => Number)
  attribute_id: number;
}

export class CreateVariantDto {
  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  id?: number;

  @IsNumber()
  @Type(() => Number)
  price: number;

  @IsNumber()
  @Type(() => Number)
  original_price: number;

  @IsNumber()
  @Type(() => Number)
  stock_quantity: number;

  @IsOptional()
  @IsString()
  barcode?: string;

  @IsOptional()
  @IsString()
  format_id?: string;

  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  discount_type?: string;

  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  discount_value?: number;

  @IsOptional()
  @IsString()
  uom?: string;

  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  uom_value?: number;

  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  gst_percentage: number;

  @ApiPropertyOptional({ type: 'string', format: 'binary' })
  @IsOptional()
  image?: any;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ProductVariantCombinationDto)
  combinations: ProductVariantCombinationDto[];
}

export class ProductVariantDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateVariantDto)
  variants: CreateVariantDto[];
}
