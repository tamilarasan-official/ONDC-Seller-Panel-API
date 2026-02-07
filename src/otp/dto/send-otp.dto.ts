import {
  IsString,
  IsNotEmpty,
  IsPhoneNumber,
  IsEnum,
  IsOptional,
  IsEmail,
  ValidateIf,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { OtpPurpose } from '../entities/otp-verification.entity';

export class SendOtpDto {
  @ApiProperty({
    description: 'Phone number with country code',
    example: '+919876543210',
  })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @IsPhoneNumber('IN')
  phone_number?: string;

  @IsOptional()
  @IsEmail()
  email?: string;
  
  @ApiProperty({
    description: 'Purpose of OTP',
    enum: OtpPurpose,
    example: OtpPurpose.REGISTRATION,
  })
  @IsEnum(OtpPurpose)
  @IsOptional()
  purpose?: OtpPurpose = OtpPurpose.REGISTRATION;
}

export class VerifyOtpDto {
  @ApiProperty({
    description: 'Phone number with country code',
    example: '+919876543210',
  })
  @IsOptional()
  @IsString()
  @ValidateIf((o) => o.phone_number && o.phone_number.trim() !== '')
  @IsPhoneNumber('IN')
  phone_number?: string;

  @IsOptional()
  @ValidateIf((o) => o.email && o.email.trim() !== '')
  @IsEmail()
  email?: string;

  @ApiProperty({
    description: '4-digit OTP',
    example: '1234',
  })
  @IsString()
  @IsNotEmpty()
  otp: string;

  @ApiProperty({
    description: 'Purpose of OTP verification',
    enum: OtpPurpose,
    example: OtpPurpose.REGISTRATION,
  })
  @IsEnum(OtpPurpose)
  @IsOptional()
  purpose?: OtpPurpose = OtpPurpose.REGISTRATION;
}
