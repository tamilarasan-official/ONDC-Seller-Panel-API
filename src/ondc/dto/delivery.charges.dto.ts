import {
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

export class DeliveryAddressDto {
  @IsString()
  @IsOptional()
  street: string;

  @IsString()
  @IsOptional()
  city: string;

  @IsString()
  @IsOptional()
  state: string;

  @IsString()
  pin_code: string;

  @IsString()
  @IsOptional()
  latitude: string;

  @IsString()
  @IsOptional()
  longitude: string;
}

export class DeliveryChargesDto {
  @IsString()
  store_id: string;

  @IsNumber()
  order_amount: number;

  @ValidateNested()
  @Type(() => DeliveryAddressDto)
  delivery_address: DeliveryAddressDto;
}
