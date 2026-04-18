import { Transform, Type } from 'class-transformer';
import {
  ArrayNotEmpty,
  IsArray,
  IsBoolean,
  IsDate,
  IsEmail,
  IsEnum,
  IsIn,
  IsLatitude,
  IsLongitude,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUrl,
  Length,
  Matches,
  MaxLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { Unique } from 'typeorm';
import { ApiProperty } from '@nestjs/swagger';
import { FOOD_TYPES } from 'src/config/constants';

export class StoreAddressDto {

  @IsEnum(['main', 'branch'])
  @IsOptional()
  @IsString()
  address_type?: string;

  @IsOptional()
  @IsString()
  display_name?: string;

  @IsOptional()
  @IsString()
  fssai_no?: string;

  @IsString()
  @Length(10, 20)
  @IsNotEmpty()
  phone_number: string;

  @Transform(({ value }) => (value === '' ? undefined : value))
  @IsString()
  @Length(10, 20)
  @IsOptional()
  alternative_phone_number?: string;

  @IsEmail()
  @IsNotEmpty()
  email: string;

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
  @Length(5, 20)
  @IsNotEmpty()
  pincode: string;

  @IsOptional()
  @IsNotEmpty()
  country: string;

  @IsString()
  @IsNotEmpty()
  formatted_address: string;

  @IsOptional()
  @IsLatitude()
  latitude: number;

  @IsOptional()
  @IsLongitude()
  longitude: number;
}

export class RegisterStoreAddressDto {

  @IsEnum(['main', 'branch'])
  @IsOptional()
  @IsString()
  address_type?: string;

  @IsOptional()
  @IsString()
  display_name?: string;

  @IsOptional()
  @IsString()
  fssai_no?: string;

  @IsString()
  @Length(10, 20)
  @IsNotEmpty()
  phone_number: string;

  @IsString()
  @Length(10, 20)
  @IsOptional()
  alternative_phone_number?: string;

  @IsEmail()
  @IsNotEmpty()
  email: string;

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
  @Length(5, 20)
  @IsNotEmpty()
  pincode: string;

  @IsOptional()
  @IsNotEmpty()
  country: string;

  @IsString()
  @IsNotEmpty()
  formatted_address: string;

  @IsOptional()
  @IsLatitude()
  latitude: number;

  @IsOptional()
  @IsLongitude()
  longitude: number;
}

export class StoreConfigDto {
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  @IsOptional()
  is_ondc_enabled?: boolean;

  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  @IsOptional()
  is_auto_invoice?: boolean;

  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  @IsOptional()
  is_gst_inclusive?: boolean;

  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  @IsOptional()
  is_stock_check?: boolean;

  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  @IsOptional()
  is_pickup_available?: boolean;

  @IsNumber()
  @Type(() => Number)
  @IsOptional()
  minimum_purchase_amount?: number;

  @IsNumber()
  @Type(() => Number)
  @IsOptional()
  delivery_type: number;

  @IsNumber()
  @Type(() => Number)
  @IsOptional()
  delivery_charge_type: number;

  @IsNumber()
  @Type(() => Number)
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

  @IsNumber()
  @Type(() => Number)
  @IsOptional()
  order_commission_percentage?: number;

  @IsArray()
  @IsOptional()
  @IsString({ each: true })
  pincodes?: string[];

  @ValidateIf((o) => o.delivery_type === 1)
  @IsNumber()
  @Type(() => Number)
  delivery_radius?: number;

  @ValidateIf((o) => o.delivery_type === 2)
  @IsArray()
  @ArrayNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => StoreZoneDto)
  zones?: StoreZoneDto[];

  @IsOptional()
  @Transform(({ value }) => {
    if (typeof value === 'string') {
      try {
        return JSON.parse(value);
      } catch (e) {
        // If parsing fails, return empty array for clearing
        if (value === '' || value === '[]') {
          return [];
        }
        return value;
      }
    }
    // If already an array/object, return as is
    return value;
  })
  @ValidateNested({ each: true })
  @Type(() => ProductTimingDto)
  product_timings?: ProductTimingDto[];
}

export class StoreZoneCityDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @IsArray()
  @IsOptional()
  @IsString({ each: true })
  pincodes: string[];

  @IsEnum(['FREE', 'FIXED', 'API'])
  @IsOptional()
  charge_mode?: string;

  @ValidateIf((o) => o.charge_mode === 'FIXED')
  @IsNumber()
  @Type(() => Number)
  @IsNotEmpty({ message: 'Fixed charge is required when charge mode is FIXED' })
  @Transform(({ obj, value }) => {
    if (obj.charge_mode !== 'FIXED') {
      return 0;
    }
    return value;
  })
  fixed_charge?: number;
}

export class StoreZoneDto {
  @IsString()
  @IsNotEmpty()
  state: string;

  @IsArray()
  @ArrayNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => StoreZoneCityDto)
  cities: StoreZoneCityDto[];
}

export class StoreConfigPincodeDto {
  @IsString()
  @IsNotEmpty()
  pincode: string;
}

export class StoreBankDetailDto {
  @IsNotEmpty()
  @IsNumber()
  @Type(() => Number)
  account_number: number;

  @IsNotEmpty()
  @IsString()
  account_holder_name: string;

  @IsNotEmpty()
  @IsString()
  bank_name: string;

  @IsOptional()
  @IsString()
  branch_name?: string; //optional

  @IsOptional()
  @IsString()
  address?: string;

  @IsNotEmpty()
  @IsString()
  ifsc_code: string;

  @IsNotEmpty()
  @IsString()
  pan_number: string;

  @IsOptional()
  @IsString()
  upi_id?: string;
}

export class StoreKYCDocumentDto {
  @IsOptional()
  @ApiProperty({ type: 'string', format: 'binary' })
  pan_card?: string;

  @IsOptional()
  @ApiProperty({ type: 'string', format: 'binary' })
  aadhar_card?: string;

  @IsOptional()
  @ApiProperty({ type: 'string', format: 'binary' })
  cancelled_cheque?: string;

  @IsOptional()
  @ApiProperty({ type: 'string', format: 'binary' })
  address_proof?: string;

  @IsOptional()
  @ApiProperty({ type: 'string', format: 'binary' })
  owner_pan_card?: string;

  @IsOptional()
  @ApiProperty({ type: 'string', format: 'binary' })
  store_front_image?: string;
}

export class StoreAvailableDayDto {
  @IsNumber()
  @Type(() => Number)
  day: number;
}

export class StoreHolidayDto {
  @IsDate()
  date: Date;
}

export class StoreTimingDto {
  @IsNotEmpty()
  @IsString()
  opening_time: string;

  @IsNotEmpty()
  @IsString()
  closing_time: string;

  @IsArray()
  @IsOptional()
  @IsString({ each: true })
  available_days?: string[];

  @IsArray()
  @IsOptional()
  @IsString({ each: true })
  holidays?: string[];
}

export class StoreDeliveryChargeDto {
  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  amount?: number;

  @IsOptional()
  @IsString()
  state?: string;

  @IsOptional()
  @IsString()
  city?: string;

  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  minimum?: number;

  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  maximum?: number;
}

export class StoreDeliveryChargeTypeDto {
  @IsNumber()
  @Type(() => Number)
  delivery_charge_type_id: number;

  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  @IsOptional()
  is_threshold?: boolean;

  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  threshold_amount?: number;

  @IsArray()
  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => StoreDeliveryChargeDto)
  deliveryCharges?: StoreDeliveryChargeDto[];
}

export class ProductTimingDto {
  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  id?: number;

  @IsOptional()
  @IsString()
  name: string;

  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  status: boolean;

  @IsNotEmpty()
  @IsString()
  start_time?: string;

  @IsNotEmpty()
  @IsString()
  end_time?: string;
}

export class CreateStoreDto {
  @IsNotEmpty()
  @IsString()
  name: string;

  @IsNotEmpty()
  @IsString()
  organization_code: string;

  @IsOptional()
  @IsString()
  logo?: string;

  @IsOptional()
  @IsString()
  gst_no?: string;

  // Optional top-level FSSAI. Historically the UI collected this per-address
  // only (StoreAddressDto.fssai_no), but some flows (authenticated edit,
  // StoreAdditionalFieldsSection) also send it at the top level. Declaring
  // it here prevents ValidationPipe({ whitelist: true }) from silently
  // dropping the field and keeps parity with UpdateStoreDto.
  @IsOptional()
  @IsString()
  fssai_no?: string;

  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  @IsOptional()
  is_kyc_verified?: boolean;

  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  @IsOptional()
  participate_ondc?: boolean;

  @IsOptional()
  @IsString()
  udhayam_id?: string;

  @IsOptional()
  @IsString()
  status?: string;

  @IsNumber()
  @Type(() => Number)
  categoryId: number;

  @IsOptional()
  @ValidateIf((o, value) => value !== null && value !== undefined && String(value).trim().length > 0)
  @IsUrl({}, { message: 'Website must be a valid URL if provided' })
  website?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => StoreAddressDto)
  addresses?: StoreAddressDto[];

  @ValidateNested()
  @Type(() => StoreConfigDto)
  config: StoreConfigDto;

  @ValidateNested()
  @Type(() => StoreBankDetailDto)
  bankDetail: StoreBankDetailDto;

  @ValidateNested()
  @Type(() => StoreKYCDocumentDto)
  kycDocument: StoreKYCDocumentDto;

  @ValidateNested()
  @Type(() => StoreTimingDto)
  timing: StoreTimingDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => StoreDeliveryChargeTypeDto)
  deliveryType?: StoreDeliveryChargeTypeDto;

  @IsOptional()
  aadhar_no?: string;

  @IsOptional()
  store_type?: string;

  @IsOptional()
  @IsEnum(['single', 'multi'], { message: 'Invalid location type' })
  @IsString()
  location_type: string;

  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  parent_store_id?: number;

  @IsEnum(['main', 'branch'])
  @IsOptional()
  @IsString()
  store_role?: string;

  @IsOptional()
  @IsString()
  @IsIn(FOOD_TYPES.map(type => type.id), { message: 'Invalid food type' })
  food_type?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  store_tags?: string[];

  @IsString()
  owner_name: string;

  @IsString()
  owner_phone_number: string;

  @IsString()
  owner_email: string;
}

export class RegisterStoreDto {
  @IsNotEmpty()
  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  logo?: string;

  @IsOptional()
  @IsString()
  gst_no?: string;

  @IsOptional()
  @IsString()
  aadhar_no?: string;

  // Optional top-level FSSAI. The self-signup UI collects fssai_no per
  // address (Single/MultiLocationForm), but declaring it here lets a client
  // also send it at the top level without ValidationPipe({ whitelist: true })
  // stripping it. The service still primarily reads the per-address value
  // (see registration() → storeAddress.fssai_no).
  @IsOptional()
  @IsString()
  fssai_no?: string;

  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  @IsOptional()
  is_kyc_verified?: boolean;

  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  @IsOptional()
  participate_ondc?: boolean;

  @IsOptional()
  @IsString()
  udhayam_id?: string;

  @IsOptional()
  @IsString()
  status?: string;

  @IsNumber()
  @Type(() => Number)
  categoryId: number;

  @IsOptional()
  @ValidateIf((o, value) => value !== null && value !== undefined && String(value).trim().length > 0)
  @IsUrl({}, { message: 'Website must be a valid URL if provided' })
  website?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => RegisterStoreAddressDto)
  addresses?: RegisterStoreAddressDto[];

  @IsOptional()
  @ValidateNested()
  @Type(() => StoreConfigDto)
  config?: StoreConfigDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => StoreBankDetailDto)
  bankDetail?: StoreBankDetailDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => StoreKYCDocumentDto)
  kycDocument?: StoreKYCDocumentDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => StoreTimingDto)
  timing?: StoreTimingDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => StoreDeliveryChargeTypeDto)
  deliveryType?: StoreDeliveryChargeTypeDto;

  @IsNotEmpty()
  store_type: string;

  @IsNotEmpty()
  @IsNumber()
  @Type(() => Number)
  user_id: number;

  @IsOptional()
  @IsEnum(['single', 'multi'])
  @IsString()
  location_type: string;

  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  parent_store_id?: number;

  @IsEnum(['main', 'branch'])
  @IsOptional()
  @IsString()
  store_role?: string;

  @IsOptional()
  @IsString()
  food_type?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  store_tags?: string[];

  @IsString()
  owner_name: string;

  @IsString()
  owner_phone_number: string;

  @IsString()
  owner_email: string;
}

export class BulkDeleteStoreImagesDto {
  @IsArray()
  @ArrayNotEmpty()
  @IsString({ each: true })
  image_urls: string[];
}
