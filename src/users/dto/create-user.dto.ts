import { Type } from 'class-transformer';
import {
  IsArray,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Length,
  IsPhoneNumber,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateUserDto {
  @IsOptional()
  // @IsNotEmpty()
  name: string;

  @IsString()
  @IsNotEmpty()
  email: string;

  @ApiProperty({
    description: 'Phone number with country code',
    example: '+919876543210',
  })
  @IsString()
  @IsNotEmpty()
  @IsPhoneNumber('IN')
  phone_number: string;

  @ApiProperty({
    description: '4-digit OTP for phone verification',
    example: '1234',
  })
  @IsString()
  @IsNotEmpty()
  @Length(4, 4)
  otp: string;

  @IsOptional()
  @IsArray({ each: false })
  @Type(() => Number)
  stores: number[];

  @IsOptional()
  @Type(() => Number)
  role: number;

  @IsOptional()
  @IsString()
  reset_token?: string;

  @IsOptional()
  @IsString()
  password?: string;

  @IsOptional()
  @IsString()
  status?: string;
}

export class ChangePasswordDto {
  @IsString()
  @IsNotEmpty()
  old_password: string;

  @IsString()
  @IsNotEmpty()
  new_password: string;

  @IsString()
  @IsNotEmpty()
  confirm_password: string;
}
