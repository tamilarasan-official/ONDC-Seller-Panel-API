import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsString,
  IsNumber,
  IsBoolean,
  IsOptional,
  IsArray,
  ValidateNested,
  IsDate,
} from 'class-validator';

class ProductImageDto {
  @IsString()
  image: string;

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
  quantity: number;

  @IsNumber()
  variantId: number;
}

class ProductVariantDto {
  @IsNumber()
  variantId: number;

  @IsOptional()
  @IsString()
  barcode: string;

  @IsNumber()
  price: number;

  @IsNumber()
  sale_price: number;

  @ApiPropertyOptional({ type: 'string', format: 'binary' })
  image: string;
}

class ProductCategorizedDetailDto {

  @IsString()
  manufacture_name: string;

  @IsOptional()
  @IsDate()
  manufacture_date?: Date;

  @IsOptional()
  @IsDate()
  expiry_date?: Date;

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

  @IsOptional()
  @IsBoolean()
  is_pre_packed?: boolean;

  @IsOptional()
  @IsBoolean()
  is_veg?: boolean;

  @IsOptional()
  @IsString()
  warranty?: string;

  @IsOptional()
  @IsBoolean()
  refurbished?: boolean;

  @IsOptional()
  @IsString()
  contact?: string;

  @IsOptional()
  @IsBoolean()
  prescription_required?: boolean;

  @IsOptional()
  @IsString()
  energy_rating?: string;
}

export class CreateProductDto {
  @IsNumber()
  storeId: number;

  @IsString()
  name: string;

  @IsString()
  @IsOptional()
  short_description?: string;

  @IsNumber()
  categoryId: number;

  @IsString()
  @IsOptional()
  barcode?: string;

  @IsNumber()
  @IsOptional()
  max_sale_quantity?: number;

  @IsNumber()
  original_price: number;

  @IsNumber()
  price: number;

  @IsOptional()
  @IsNumber()
  discount?: number;

  @IsOptional()
  @IsNumber()
  gst_percentage?: number;

  @IsOptional()
  @IsNumber()
  gst_price?: number;

  @IsOptional()
  @IsBoolean()
  is_gst_inclusive?: boolean;

  @IsOptional()
  @IsNumber()
  length?: number;

  @IsOptional()
  @IsNumber()
  breadth?: number;

  @IsOptional()
  @IsNumber()
  height?: number;

  @IsOptional()
  @IsString()
  dimension_uom?: string;

  @IsOptional()
  @IsNumber()
  weight?: number;

  @IsOptional()
  @IsString()
  weight_uom?: string;

  @IsOptional()
  @IsBoolean()
  is_cancellable?: boolean;

  @IsOptional()
  @IsBoolean()
  is_returnable?: boolean;

  @IsOptional()
  @IsNumber()
  return_window?: number;

  @IsOptional()
  @IsNumber()
  shipment_buffer_window?: number;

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
  sequence: number;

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
