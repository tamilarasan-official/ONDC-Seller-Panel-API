import { Transform, Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  ValidateIf,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  ValidateNested,
} from 'class-validator';

class ItemsDto {
  @IsNumber()
  @Type(() => Number)
  @IsNotEmpty()
  item_id: number;

  @IsNotEmpty()
  product_id: number | string;

  @IsNumber()
  @Type(() => Number)
  @IsNotEmpty()
  quantity: number;
}

export class GenerateInvoiceDto {
  @IsNotEmpty({ message: 'Order ID is required' })
  @IsNumber()
  @Type(() => Number)
  order_id: number;

  @ValidateIf((o) => !o.cancel_entire_order)
  @IsArray()
  @ArrayMinSize(1, { message: 'Items are required' })
  @ValidateNested({ each: true })
  @Type(() => ItemsDto)
  items: ItemsDto[];

  @ValidateIf((o) => o.type === 'cancel' && o.cancel_entire_order === true)
  @IsNumber()
  @Type(() => Number)
  @IsNotEmpty({ message: 'cancel_reason_id is required when canceling entire order' })
  cancel_reason_id?: number;

  @Transform(({ value }) => value === 'true' || value === true)
  @IsOptional()
  @IsBoolean()
  cancel_entire_order?: boolean;

  @Transform(({ value }) => value === 'true' || value === true)
  @IsOptional()
  @IsBoolean()
  is_from_buyer?: boolean;

  @IsNotEmpty({ message: 'Invoice type is required' })
  @IsString()
  @IsIn(['bill', 'cancel', 'return'], { message: 'Invalid invoice type' })
  type: 'bill' | 'cancel' | 'return';

  @IsString()
  @IsOptional()
  @Matches(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?$/, {
    message: 'preparation_time must be in ISO8601 duration format (e.g., PT30M, PT2H30M, PT1H30M30S)'
  })
  preparation_time: string;
}

class ReturnItemDto {
  @IsNotEmpty()
  product_id: number | string;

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
  @ArrayMinSize(1, { message: 'Items array cannot be empty' })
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