import {

  IsDecimal,
  IsEmail,
  IsLatitude,
  IsLongitude,
  IsNotEmpty,
  IsOptional,
  IsString,
  Length,
} from 'class-validator';
import { Unique } from 'typeorm';


export class CreateStoreAddressDto {
  @IsString()
  @Length(10, 20)
  @IsNotEmpty()
  @Unique(['phone_number'])
  phone_number: string;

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

  @IsString()
  @IsNotEmpty()
  country: string;

  @IsString()
  @IsNotEmpty()
  formatted_address: string;

  @IsLatitude()
  @IsNotEmpty()
  latitude: number;

  @IsLongitude()
  @IsNotEmpty()
  longitude: number;

  @IsString()
  @Length(10, 20)
  @IsOptional()
  @Unique(['phone_number'])
  alternate_phone_number: string;

  @IsEmail()
  @IsOptional()
  alternate_email: string;
}
