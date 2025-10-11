import { IsString, IsOptional, IsNotEmpty, IsNumber, IsIn } from 'class-validator';
import { Type } from 'class-transformer';

export class RegisterStoreTokenDto {
  @IsNumber()
  @IsNotEmpty()
  @Type(() => Number)
  store_id: number;

  @IsString()
  @IsNotEmpty()
  token: string;

  @IsString()
  @IsOptional()
  device_id?: string;

  @IsString()
  @IsOptional()
  @IsIn(['web', 'android', 'ios','unknown'])
  device_type?: string;

  @IsString()
  @IsOptional()
  browser?: string;
}
