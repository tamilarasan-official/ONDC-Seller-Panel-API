import { Type } from 'class-transformer';
import {
  IsArray,
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';

class ItemsDto {
  @IsNotEmpty()
  product_id: number | string;

  @IsNumber()
  @Type(() => Number)
  @IsNotEmpty()
  quantity: number;

  @IsNumber()
  @Type(() => Number)
  @IsNotEmpty()
  price: number;
}

class AddressDto {
  @IsString()
  @IsNotEmpty()
  address1: string;

  @IsString()
  @IsNotEmpty()
  address2: string;

  @IsString()
  @IsNotEmpty()
  address3: string;

  @IsString()
  @IsNotEmpty()
  city: string;

  @IsString()
  @IsNotEmpty()
  state: string;

  @IsString()
  @IsNotEmpty()
  country: string;

  @IsString()
  @IsNotEmpty()
  pincode: string;

  @IsString()
  @IsOptional()
  gps: string;
}

class BillingDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @IsString()
  @IsOptional()
  email: string;

  @IsString()
  @IsNotEmpty()
  phone: string;

  @IsObject()
  @ValidateNested()
  @Type(() => AddressDto)
  address: AddressDto;
}

class ShippingDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @IsString()
  @IsOptional()
  email: string;

  @IsString()
  @IsNotEmpty()
  phone: string;

  @IsObject()
  @ValidateNested()
  @Type(() => AddressDto)
  address: AddressDto;
}

export class CreateOrderDto {
  @IsString()
  @IsNotEmpty()
  contact_number: string;

  @IsNumber()
  @Type(() => Number)
  @IsNotEmpty()
  store_id: number;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ItemsDto)
  items: ItemsDto[];

  @IsObject()
  @ValidateNested()
  @Type(() => BillingDto)
  billing: BillingDto;

  @IsObject()
  @ValidateNested()
  @Type(() => ShippingDto)
  shipping: ShippingDto;

  @IsString()
  @IsNotEmpty()
  @IsIn(['ondc', 'tazty'], { message: 'Invalid order_through' })
  order_through: string;

  @IsString()
  @IsNotEmpty()
  delivery_type: string;

  @IsString()
  @IsNotEmpty()
  payment_method: string;

  @IsString()
  @IsNotEmpty()
  payment_status: string;

  @IsOptional()
  @IsString()
  pickup_date_time: string;

  @IsNumber()
  @Type(() => Number)
  @IsNotEmpty()
  delivery_charge: number;

  @IsNumber()
  @Type(() => Number)
  @IsNotEmpty()
  total_amount: number;

  @IsString()
  @IsNotEmpty()
  external_order_no: string;
}
