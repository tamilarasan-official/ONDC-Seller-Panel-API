import { PartialType } from '@nestjs/mapped-types';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsString,
  IsNumber,
  IsBoolean,
  IsOptional,
  IsArray,
  ValidateNested,
  IsObject,
} from 'class-validator';

class ProductInventoryDto {
  @IsNumber()
  @Type(() => Number)
  quantity: number;

  @IsNumber()
  @Type(() => Number)
  variantId: number;
}

class ProductVariantCombinationDto {
  @IsNumber()
  @Type(() => Number)
  variantId: number;
}

export class CreateProductDto {
  @IsNumber()
  @Type(() => Number)
  store_id: number;

  @IsString()
  name: string;

  @IsString()
  @IsOptional()
  short_description?: string;

  @IsNumber()
  @Type(() => Number)
  category_id: number;

  @IsString()
  @IsOptional()
  barcode?: string;

  @IsNumber()
  @Type(() => Number)
  @IsOptional()
  max_sale_quantity?: number;

  @IsNumber()
  @Type(() => Number)
  @IsOptional()
  stock_quantity?: number;

  @IsNumber()
  @Type(() => Number)
  original_price: number;

  @IsNumber()
  @Type(() => Number)
  price: number;

  @IsOptional()
  @IsString()
  discount_type?: string;

  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  discount_value?: number;

  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  gst_percentage?: number;

  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  gst_price?: number;

  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  length?: number;

  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  breadth?: number;

  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  height?: number;

  @IsOptional()
  @IsString()
  dimension_uom?: string;

  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  weight?: number;

  @IsOptional()
  @IsString()
  weight_uom?: string;

  @IsOptional()
  @IsString()
  brand: string;

  @Transform(({ value }) => value === 'true' || value === true)
  @IsOptional()
  @IsBoolean()
  is_cancellable?: boolean;

  @Transform(({ value }) => value === 'true' || value === true)
  @IsOptional()
  @IsBoolean()
  is_returnable?: boolean;

  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  return_window?: number;

  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  shipment_buffer_window?: number;

  @Transform(({ value }) => value === 'true' || value === true)
  @IsOptional()
  @IsBoolean()
  status?: boolean;

  @IsOptional()
  @IsString()
  uom?: string;

  @IsOptional()
  @IsString()
  uom_value?: string;

  @IsOptional()
  @IsString()
  thumbnail_image: string;

  @IsOptional()
  @IsString()
  long_description?: string;

  @IsNumber()
  @Type(() => Number)
  sequence: number;

  @IsObject()
  @IsOptional()
  custom_fields?: object;

  @Transform(({ value }) => value === 'true' || value === true)
  @IsOptional()
  @IsBoolean()
  have_variant?: boolean;

  @Transform(({ value }) => value === 'true' || value === true)
  @IsOptional()
  @IsBoolean()
  have_customization?: boolean;


  @IsOptional()
  @ApiPropertyOptional({ type: 'string', format: 'binary', isArray: true })
  images?: string[];

  @IsArray()
  @IsOptional()
  @IsString({ each: true })
  tags?: string[];  

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ProductInventoryDto)
  inventory?: ProductInventoryDto[];
}

class CustomizationAddonDto {
  @IsNumber()
  @Type(() => Number)
  customization_category_id: number;
}

export class CreateProductCustomizationDto {
  @IsNumber()
  @Type(() => Number)
  customization_category_id: number;

  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description: string;

  @IsOptional()
  @IsString()
  image: string;

  @IsNumber()
  @Type(() => Number)
  original_price: number;

  @IsNumber()
  @Type(() => Number)
  price: number;

  @IsNumber()
  @Type(() => Number)
  gst_percentage: number;

  @IsNumber()
  @Type(() => Number)
  stock: number;

  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  is_veg: boolean;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CustomizationAddonDto)
  addons?: CustomizationAddonDto[];

  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  default: boolean;
}

export class UpdateProductCustomizationDto extends PartialType(
  CreateProductCustomizationDto,
) {}
