import { IsArray, IsOptional, IsString, ArrayNotEmpty, IsInt, Min } from 'class-validator';
import { Type } from 'class-transformer';

export class ShiprocketCancelOrderDto {
  @IsOptional()
  @IsArray()
  @Type(() => Number)
  @IsInt({ each: true })
  @Min(1, { each: true })
  ids?: number[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  awb_codes?: string[];

  @IsOptional()
  @IsString()
  reason?: string;
}

