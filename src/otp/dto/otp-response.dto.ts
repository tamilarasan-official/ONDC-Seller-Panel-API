import { Optional } from '@nestjs/common';
import { ApiProperty } from '@nestjs/swagger';

export class OtpResponseDto {
  @ApiProperty()
  success: boolean;

  @ApiProperty()
  message: string;

  @ApiProperty()
  phone_number?: string;

  @ApiProperty()
  email?: string;

  @ApiProperty()
  expires_in_minutes: number;

  @ApiProperty()
  otp?: string; // Only for development/testing

  @ApiProperty()
  messageRequestId?: string;

  @ApiProperty()
  incorrectNum?: string[];

  @ApiProperty()
  timestamp: Date;
}

export class VerifyOtpResponseDto {
  @ApiProperty()
  success: boolean;

  @ApiProperty()
  message: string;

  @ApiProperty()
  verified: boolean;

  @ApiProperty()
  phone_number?: string;

  @ApiProperty()
  email?: string;

  @ApiProperty()
  reset_token?: string;

  @ApiProperty()
  attempts_remaining?: number;

  @ApiProperty()
  timestamp: Date;
}


export class SmsResponseDto {
  @ApiProperty()
  success: boolean;

  @ApiProperty()
  message: string;

  @ApiProperty()
  @Optional()
  failed_phone_number?: string[];
}
