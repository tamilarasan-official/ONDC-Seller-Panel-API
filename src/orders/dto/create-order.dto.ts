import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  ValidateNested,
  IsEnum,
  ArrayMinSize,
  IsPositive,
  IsPostalCode,
  Matches,
  Length,
  Min,
  IsDefined,
  IsNumberString,
  Max,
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
  country: string = 'India';

  @Transform(({ value }) => String(value ?? '').replace(/\s+/g, '').trim())
  @IsPostalCode('IN', { message: 'Invalid Indian pincode' })
  @IsNotEmpty()
  pincode: string;

  @IsString()
  @IsOptional()
  @Matches(/^[-+]?([1-8]?\d(\.\d+)?|90(\.0+)?),\s*[-+]?(180(\.0+)?|((1[0-7]\d)|([1-9]?\d))(\.\d+)?)$/, { message: 'GPS must be a valid latitude and longitude' })
  gps?: string;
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
  @IsDefined()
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
  @IsDefined()
  @Type(() => AddressDto)
  address: AddressDto;
}

class BuyerAppSettlementConfigDto {
  @IsString()
  @IsOptional()
  buyer_app_finder_fee_type?: string;

  @IsString()
  @IsOptional()
  buyer_app_finder_fee_amount?: string;

  @IsString()
  @IsOptional()
  settlement_basis?: string;

  @IsString()
  @IsOptional()
  settlement_window?: string;

  @Transform(({ value }) => value != null ? String(value) : value)
  @IsString()
  @IsOptional()
  withholding_amount?: string;

  @Transform(({ value }) => value != null ? String(value) : value)
  @IsString()
  @IsOptional()
  platform_fee?: string;

  @Transform(({ value }) => value != null ? String(value) : value)
  @IsString()
  @IsOptional()
  platform_fee_tax?: string;

  @Transform(({ value }) => value != null ? String(value) : value)
  @IsString()
  @IsOptional()
  platform_percent?: string;

  @IsNumber()
  @Type(() => Number)
  @IsOptional()
  buyer_app_charges?: number;

  @Transform(({ value }) => value != null ? String(value) : value)
  @IsString()
  @IsOptional()
  settlement_amount?: string;

  @IsString()
  @IsOptional()
  settlement_done_by?: string;

  @IsNumber()
  @Type(() => Number)
  @IsOptional()
  buyer_app_charges_tax?: number;

  @Transform(({ value }) => value != null ? String(value) : value)
  @IsString()
  @IsOptional()
  payment_gateway_charges?: string;

  @IsNumber()
  @Type(() => Number)
  @IsOptional()
  total_buyer_app_charges?: number;

  @Transform(({ value }) => value != null ? String(value) : value)
  @IsString()
  @IsOptional()
  payment_gateway_charges_percent?: string;
}

export class CreateOrderDto {
  @IsString()
  @IsNotEmpty()
  @Transform(({ value }) => {
    const digits = String(value ?? '').replace(/\D/g, '');
    return digits.length > 10 && digits.startsWith('91')
      ? digits.slice(-10)
      : digits;
  })
  @IsNumberString({ no_symbols: true }, { message: 'contact_number must contain digits only' })
  @Length(10, 10, { message: 'contact_number must be exactly 10 digits' })
  contact_number: string;

  @IsNumber()
  @Type(() => Number)
  @IsNotEmpty()
  store_id: number;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => ItemsDto)
  items: ItemsDto[];

  @IsObject()
  @ValidateNested()
  @Type(() => BillingDto)
  billing: BillingDto;

  @IsObject()
  @ValidateNested()
  @IsDefined()
  @Type(() => ShippingDto)
  shipping: ShippingDto;

  @IsString()
  @IsNotEmpty()
  @IsIn(['ondc', 'tazty'], { message: 'Invalid order_through' })
  order_through: string;

  @IsString()
  @IsNotEmpty()
  @IsIn(['Delivery', 'Pickup'], { message: 'Invalid delivery_type' })
  delivery_type: string;

  @IsString()
  @IsNotEmpty()
  @IsIn(['cash', 'cod', 'online'], { message: 'Invalid payment_method' })
  payment_method: string;

  @IsString()
  @IsNotEmpty()
  @IsIn(['pending', 'received'], { message: 'Invalid payment_status' })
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
  @IsOptional()
  @Min(0, { message: 'tip_amount must be zero or positive' })
  tip_amount?: number;

  @IsNumber()
  @Type(() => Number)
  @IsNotEmpty()
  @IsPositive({ message: 'total_amount must be positive' })
  total_amount: number;

  @IsString()
  @IsNotEmpty()
  external_order_no: string;

  @IsString()
  @IsOptional()
  instructions: string;

  // Payment Information
  @IsString()
  @IsOptional()
  transaction_id?: string;

  @IsNumber()
  @Type(() => Number)
  @IsOptional()
  transaction_amount?: number;

  @IsString()
  @IsOptional()
  currency?: string = 'INR';

  @IsEnum(['buyer', 'seller'], { message: 'collected_by must be either buyer or seller' })
  @IsOptional()
  collected_by?: 'buyer' | 'seller';

  // ONDC Buyer App Settlement Configuration
  @IsObject()
  @ValidateNested()
  @Type(() => BuyerAppSettlementConfigDto)
  @IsOptional()
  buyer_app_settlement_config?: BuyerAppSettlementConfigDto;

  @IsNumber()
  @Type(() => Number)
  @IsOptional()
  @Min(0, { message: 'delivery_fee_tax must be zero or positive' })
  delivery_fee_tax?: number;

  @IsNumber()
  @Type(() => Number)
  @IsOptional()
  @Min(0, { message: 'platform_fee_tax must be zero or positive' })
  platform_fee_tax?: number;

  @IsNumber()
  @Type(() => Number)
  @IsOptional()
  @Min(0)
  platform_charge?: number;

  @IsNumber()
  @Type(() => Number)
  @IsOptional()
  @Min(0)
  @Max(100)
  delivery_percent?: number;

  @IsNumber()
  @Type(() => Number)
  @IsOptional()
  @Min(0)
  @Max(100)
  platform_percent?: number;
}
