import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';

class ItemsDto {
  @IsNumber()
  @Type(() => Number)
  @IsNotEmpty()
  item_id: number;

  @IsNumber()
  @Type(() => Number)
  @IsNotEmpty()
  product_id: number;

  @IsNumber()
  @Type(() => Number)
  @IsNotEmpty()
  quantity: number;
}

export class GenerateInvoiceDto {
  @IsNotEmpty()
  @IsNumber()
  @Type(() => Number)
  order_id: number;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ItemsDto)
  items: ItemsDto[];

  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  cancel_reason_id?: number;

  @Transform(({ value }) => value === 'true' || value === true)
  @IsOptional()
  @IsBoolean()
  cancel_entire_order?: boolean;

  @IsNotEmpty()
  type: 'bill' | 'cancel' | 'return';
}

class ReturnItemDto {
  @IsNumber()
  @Type(() => Number)
  @IsNotEmpty()
  product_id: number;

  @IsNumber()
  @Type(() => Number)
  @IsNotEmpty()
  quantity: number;

  @IsString()
  @IsNotEmpty()
  return_reason: string;

  @IsString()
  @IsNotEmpty()
  ttl_approval: string;

  @IsString()
  @IsNotEmpty()
  ttl_reverseqc: string;

  @IsString()
  @IsNotEmpty()
  return_image: string;
}

export class ReturnInvoiceDto {
  @IsNotEmpty()
  @IsNumber()
  @Type(() => Number)
  order_id: number;

  @IsNumber()
  @IsNotEmpty()
  store_id: number;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ReturnItemDto)
  items: ReturnItemDto[];

  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  @IsOptional()
  is_from_buyer?: boolean;

  @IsString()
  @IsNotEmpty()
  external_reference_value: string;
}