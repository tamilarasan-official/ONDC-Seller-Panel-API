import { PartialType } from '@nestjs/swagger';
import { CreateOrderDto } from './create-order.dto';
import { IsNotEmpty, IsNumber, IsOptional, IsString, Matches } from 'class-validator';
import { Type } from 'class-transformer';

export class PreparationTimeDto {
  @IsNumber()
  @Type(() => Number)
  @IsNotEmpty()
  order_id: number;

  @IsString()
  @IsNotEmpty()
  @Matches(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?$/, {
    message: 'preparation_time must be in ISO8601 duration format (e.g., PT30M, PT2H30M, PT1H30M30S)'
  })
  preparation_time: string;
}

export class UpdateOrderDto extends PartialType(CreateOrderDto) { }

export class UpdateOrderCancelDto {
  @IsString()
  @IsNotEmpty()
  external_order_id: string;

  @IsString()
  @IsOptional()
  cancel_code?: string;

  @IsString()
  @IsOptional()
  cancel_reason?: string;

  @IsString()
  @IsOptional()
  cancelled_by?: string;
}