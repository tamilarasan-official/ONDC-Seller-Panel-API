import { IsString, IsNumber, IsOptional, MinLength } from 'class-validator';
import { Type } from 'class-transformer';

export class ShiprocketAddPickupDto {
  @IsString()
  pickup_location: string;

  @IsString()
  name: string;

  @IsString()
  email: string;

  @IsString()
  phone: string;

  @IsString()
  @MinLength(10)
  address: string;

  @IsString()
  @IsOptional()
  address_2?: string;

  @IsString()
  city: string;

  @IsString()
  state: string;

  @IsString()
  country: string;

  @IsString()
  pin_code: string;

  @IsNumber()
  @Type(() => Number)
  lat: number;

  @IsNumber()
  @Type(() => Number)
  long: number;

  @IsOptional()
  @Type(() => Number)
  is_hyperlocal?: number; // 1 for hyperlocal
}
