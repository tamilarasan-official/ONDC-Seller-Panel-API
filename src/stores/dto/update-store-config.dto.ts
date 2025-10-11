import {
  ArrayNotEmpty,
  IsArray,
  IsBoolean,
  IsDecimal,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { StoreZoneDto } from './create-store.dto';
import { Type } from 'class-transformer';

export class UpdateStoreConfigDto {
  @IsBoolean()
  @IsOptional()
  is_ondc_enabled?: boolean;

  @IsBoolean()
  @IsOptional()
  is_auto_invoice?: boolean;

  @IsBoolean()
  @IsOptional()
  is_gst_inclusive?: boolean;

  @IsBoolean()
  @IsOptional()
  is_stock_check?: boolean;

  @IsBoolean()
  @IsOptional()
  is_pickup_available?: boolean;

  @IsNumber()
  @IsOptional()
  minimum_purchase_amount?: number;

  @IsNumber()
  @IsOptional()
  delivery_type: number;

  @IsNumber()
  @IsOptional()
  delivery_charge_type: number;

  @IsNumber()
  @IsOptional()
  delivery_charges_acquired_by: number;

  @IsString()
  @IsOptional()
  delivery_tat?: string;

  @IsString()
  @IsOptional()
  @Matches(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?$/, {
    message: 'order_preparation_time must be in ISO8601 duration format (e.g., PT30M, PT2H30M, PT1H30M30S)'
  })
  order_preparation_time?: string;

  @ValidateIf((o) => o.delivery_type === 1)
  @IsArray()
  @ArrayNotEmpty({ message: 'Pincodes array cannot be empty if provided' })
  @IsString({ each: true })
  pincodes?: string[];

  @ValidateIf((o) => o.delivery_type === 2)
  @IsArray()
  @ArrayNotEmpty({ message: 'Zones array cannot be empty if provided' })
  @ValidateNested({ each: true })
  @Type(() => StoreZoneDto)
  zones?: StoreZoneDto[];
}
