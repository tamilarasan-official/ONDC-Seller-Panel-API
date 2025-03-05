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

  @IsString()
  sku: string;

  @IsString()
  barcode: string;

  @IsNumber()
  price: number;

  @IsNumber()
  sale_price: number;

  @IsString()
  image: string;
}

class ProductCategorizedDetailDto {
  @IsDate()
  @IsOptional()
  manufacture_date?: Date;

  @IsDate()
  @IsOptional()
  expiry_date?: Date;

  @IsString()
  @IsOptional()
  author?: string;

  @IsString()
  @IsOptional()
  language?: string;

  @IsString()
  @IsOptional()
  country_of_origin?: string;

  @IsString()
  @IsOptional()
  pages?: string;

  @IsString()
  @IsOptional()
  binding?: string;

  @IsBoolean()
  @IsOptional()
  is_isbn_synced?: boolean;

  @IsString()
  @IsOptional()
  isbn?: string;

  @IsString()
  @IsOptional()
  instructions?: string;

  @IsString()
  @IsOptional()
  nutritional_information?: string;

  @IsString()
  @IsOptional()
  additive_information?: string;

  @IsString()
  @IsOptional()
  back_image?: string;

  @IsString()
  @IsOptional()
  manufacturer_fssai_no?: string;1

  @IsString()
  @IsOptional()
  importer_fssai_no?: string;

  @IsBoolean()
  @IsOptional()
  is_pre_packed?: boolean;

  @IsBoolean()
  @IsOptional()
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
  sku: string;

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

  @IsNumber()
  @IsOptional()
  discount?: number;

  @IsNumber()
  @IsOptional()
  gst_percentage?: number;

  @IsNumber()
  @IsOptional()
  gst_price?: number;

  @IsBoolean()
  @IsOptional()
  is_gst_inclusive?: boolean;

  @IsNumber()
  @IsOptional()
  length?: number;

  @IsNumber()
  @IsOptional()
  breadth?: number;

  @IsNumber()
  @IsOptional()
  height?: number;

  @IsString()
  @IsOptional()
  dimension_uom?: string;

  @IsNumber()
  @IsOptional()
  weight?: number;

  @IsString()
  @IsOptional()
  weight_uom?: string;

  @IsBoolean()
  @IsOptional()
  is_cancellable?: boolean;

  @IsBoolean()
  @IsOptional()
  is_returnable?: boolean;

  @IsNumber()
  @IsOptional()
  return_window?: number;

  @IsNumber()
  @IsOptional()
  shipment_buffer_window?: number;

  @IsBoolean()
  @IsOptional()
  status?: boolean;

  @IsString()
  @IsOptional()
  uom?: string;

  @IsString()
  @IsOptional()
  thumbnail_image?: string;

  @IsString()
  @IsOptional()
  long_description?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ProductImageDto)
  images: ProductImageDto[];

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ProductTagDto)
  tags: ProductTagDto[];

  @ValidateNested()
  @Type(() => ProductCategorizedDetailDto)
  categorizedDetail: ProductCategorizedDetailDto;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ProductVariantDto)
  variants: ProductVariantDto[];

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ProductInventoryDto)
  inventory: ProductInventoryDto[];
}
