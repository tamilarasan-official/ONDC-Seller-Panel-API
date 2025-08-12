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
import { Variant } from 'src/attributes/entities/variant.entity';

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
  variant_id: number;

  @IsNumber()
  @Type(() => Number)
  attribute_id: number;
}

class VariantDto {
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

  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  original_price?: number;

  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  price?: number;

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
  uom_value?: number;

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
  is_addon_item?: boolean;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => VariantDto)
  variants: VariantDto[] = [];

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

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ProductAttributeDto)
  attributes?: ProductAttributeDto[];
}

class ProductAttributeDto {
  @IsNumber()
  @Type(() => Number)
  attribute_id: number;

  @IsNumber()
  @Type(() => Number)
  variant_id: number;
}

class ProductAddonDto {

  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  id?: number;

  @IsNumber()
  @Type(() => Number)
  product_id: number;

  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  original_price?: number;

  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  price?: number;

  @IsOptional()
  @IsString()
  discount_type?: string;

  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  discount_value?: number;

  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  is_default: boolean;
}

export class CreateProductAddonDto {
  @IsNumber()
  @Type(() => Number)
  customization_category_id: number;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ProductAddonDto)
  addons: ProductAddonDto[];
}

export class UpdateProductAddonDto extends PartialType(CreateProductAddonDto) {}
