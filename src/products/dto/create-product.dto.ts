import { PartialType } from '@nestjs/mapped-types';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsString,
  IsNumber,
  IsBoolean,
  IsOptional,
  IsArray,
  ValidateNested,
  IsDate,
  IsObject,
} from 'class-validator';

class ProductImageDto {
  @IsString()
  image: string;

  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  @IsOptional()
  status?: boolean;
}

class ProductTagDto {
  @IsString()
  name: string;
}

class ProductInventoryDto {
  @IsNumber()
  @Type(() => Number)
  quantity: number;

  @IsNumber()
  @Type(() => Number)
  variantId: number;
}

class ProductVariantDto {
  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  id: number;

  @IsNumber()
  @Type(() => Number)
  variantId: number;

  @IsOptional()
  @IsString()
  barcode: string;

  @IsNumber()
  @Type(() => Number)
  price: number;

  @IsNumber()
  @Type(() => Number)
  sale_price: number;

  @ApiPropertyOptional({ type: 'string', format: 'binary' })
  image: string;
}

class ProductCategorizedDetailDto {
  @IsString()
  manufacture_name: string;

  @IsOptional()
  @IsString()
  manufacture_date?: string;

  @IsOptional()
  @IsString()
  expiry_date?: string;

  @IsOptional()
  @IsString()
  author?: string;

  @IsOptional()
  @IsString()
  language?: string;

  @IsOptional()
  @IsString()
  country_of_origin?: string;

  @IsOptional()
  @IsString()
  pages?: string;

  @IsOptional()
  @IsString()
  binding?: string;

  @Transform(({ value }) => value === 'true' || value === true)
  @IsOptional()
  @IsBoolean()
  is_isbn_synced?: boolean;

  @IsOptional()
  @IsString()
  isbn?: string;

  @IsOptional()
  @IsString()
  instructions?: string;

  @IsOptional()
  @IsString()
  nutritional_information?: string;

  @IsOptional()
  @IsString()
  additive_information?: string;

  @IsOptional()
  @IsString()
  back_image?: string;

  @IsOptional()
  @IsString()
  manufacturer_fssai_no?: string;
  1;

  @IsOptional()
  @IsString()
  importer_fssai_no?: string;

  @Transform(({ value }) => value === 'true' || value === true)
  @IsOptional()
  @IsBoolean()
  is_pre_packed?: boolean;

  @Transform(({ value }) => value === 'true' || value === true)
  @IsOptional()
  @IsBoolean()
  is_veg?: boolean;

  @IsOptional()
  @IsString()
  warranty?: string;

  @Transform(({ value }) => value === 'true' || value === true)
  @IsOptional()
  @IsBoolean()
  refurbished?: boolean;

  @IsOptional()
  @IsString()
  contact?: string;

  @Transform(({ value }) => value === 'true' || value === true)
  @IsOptional()
  @IsBoolean()
  prescription_required?: boolean;

  @IsOptional()
  @IsString()
  energy_rating?: string;
}

export class CreateProductDto {
  @IsNumber()
  @Type(() => Number)
  storeId: number;

  @IsString()
  name: string;

  @IsString()
  @IsOptional()
  short_description?: string;

  @IsNumber()
  @Type(() => Number)
  categoryId: number;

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
  @IsNumber()
  @Type(() => Number)
  discount?: number;

  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  gst_percentage?: number;

  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  gst_price?: number;

  @Transform(({ value }) => value === 'true' || value === true)
  @IsOptional()
  @IsBoolean()
  is_gst_inclusive?: boolean;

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
  thumbnail_image?: string;

  @IsOptional()
  @IsString()
  long_description?: string;

  @IsNumber()
  @Type(() => Number)
  sequence: number;

  @IsObject()
  @IsOptional()
  custom_fields?: object;

  @IsOptional()
  @IsString()
  meta_title?: string;

  @IsOptional()
  @IsString()
  meta_description?: string;

  @IsOptional()
  @IsString()
  meta_image?: string;

  @ApiPropertyOptional({ type: 'string', format: 'binary', isArray: true })
  images?: string[];

  @IsArray()
  @IsOptional()
  @IsString({ each: true })
  tags?: string[];

  @ValidateNested()
  @Type(() => ProductCategorizedDetailDto)
  categorizedDetail: ProductCategorizedDetailDto;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ProductVariantDto)
  variants: ProductVariantDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ProductInventoryDto)
  inventory: ProductInventoryDto[];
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
  gst_price: number;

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

export class UpdateProductCustomizationDto extends PartialType(CreateProductCustomizationDto) {
  
}