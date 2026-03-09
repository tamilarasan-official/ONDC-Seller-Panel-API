import { IsString, IsOptional, IsIn } from 'class-validator';

export class RegisterUserTokenDto {
  @IsString()
  token: string;

  @IsString()
  @IsOptional()
  @IsIn(['web', 'android', 'ios', 'unknown'])
  device_type?: string;

  @IsString()
  @IsOptional()
  device_id?: string;

  @IsString()
  @IsOptional()
  browser?: string;
}
