

export class CreateInvoiceDto {

}

import { IsInt, IsNumber, IsString, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';

class WeightDto {
  @IsNumber()
  value: number;

  @IsString()
  unit: string;
}

class DimensionsDto {
  @IsString()
  unit: string;

  @IsNumber()
  length: number;

  @IsNumber()
  width: number;

  @IsNumber()
  height: number;
}

export class CreateLogisticDto {
  @IsInt()
  invoice_id: number;

  @IsString()
  shipping_direction: string;

  @ValidateNested()
  @Type(() => WeightDto)
  weight: WeightDto;

  @ValidateNested()
  @Type(() => DimensionsDto)
  dimensions: DimensionsDto;
}
