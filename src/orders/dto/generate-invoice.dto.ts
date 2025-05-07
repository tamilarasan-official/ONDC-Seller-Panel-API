import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsNotEmpty,
  IsNumber,
  IsOptional,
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
  cancel_reason_id: number;

  @Transform(({ value }) => value === 'true' || value === true)
  @IsOptional()
  @IsBoolean()
  cancel_entire_order?: boolean;

  @IsNotEmpty()
  type: 'bill' | 'cancel' | 'return';
}
