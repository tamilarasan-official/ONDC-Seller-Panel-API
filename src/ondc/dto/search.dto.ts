import { Type } from 'class-transformer';
import {
  IsArray,
  IsNumber,
  IsOptional,
  IsString,
  IsDateString,
} from 'class-validator';

export class StoreSearchDto {
  @IsOptional()
  @IsString()
  domain: string;

  @IsString()
  @IsOptional()
  partner_code: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  city?: string[];

  @IsOptional()
  @IsArray()
  @IsNumber({}, { each: true })
  id?: number[];

  @IsOptional()
  @IsString()
  pincode?: string;

  @IsOptional()
  @IsDateString()
  last_updated_at?: string;
}

export class ProductSearchDto {
  @IsNumber()
  @Type(() => Number)
  store_id: number;

  @IsOptional()
  @IsDateString()
  last_updated_at?: string;

  @IsOptional()
  @IsArray()
  product_ids?: [];
}
