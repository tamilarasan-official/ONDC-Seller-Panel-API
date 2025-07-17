import {
  IsString,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsBoolean,
  IsArray,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

class CategoryDTO {
  @IsString()
  @IsNotEmpty()
  $oid: string;

  @IsString()
  @IsNotEmpty()
  name: string;
}

class PricesDTO {
  @IsNumber()
  originalPrice: number;

  @IsNumber()
  price: number;

  @IsNumber()
  discount: number;

  @IsNumber()
  gst_percent: number;
}

class ManufacturerDTO {
  @IsString()
  @IsNotEmpty()
  manufacturer_name: string;

  @IsString()
  manufactured_date: string;

  @IsString()
  manufacturer_address: string;

  @IsString()
  manufacturer_contact: string;

  @IsBoolean()
  is_prepacked_food: boolean;

  @IsString()
  nutritional_info: string;

  @IsString()
  additive_info: string;

  @IsString()
  instructions: string;

  @IsString()
  imported_product_country_of_origin: string;

  @IsString()
  manufacturer_fssai: string;

  @IsString()
  importer_fssai: string;

  @IsString()
  common_name_commodity: string;
}

export class PredefineProductDto {
  @IsString()
  productId: string;

  @IsString()
  barcode: string;

  @ValidateNested()
  @Type(() => CategoryDTO)
  category: CategoryDTO;

  @IsArray()
  @IsString({ each: true })
  image: string[];

  @ValidateNested()
  @Type(() => PricesDTO)
  prices: PricesDTO;

  @IsString()
  uom: string;

  @IsNumber()
  uom_value: number;

  @IsString()
  name: string;

  @IsString()
  description: string;

  @IsNumber()
  stock_quantity: number;

  @ValidateNested()
  @Type(() => ManufacturerDTO)
  manufacturer: ManufacturerDTO;
}
