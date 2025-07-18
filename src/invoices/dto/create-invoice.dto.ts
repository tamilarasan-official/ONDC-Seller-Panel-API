import { IsInt, IsNumber, IsString, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';

export class CreateInvoiceDto {

}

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

export class CreateShipmentDimensionsDto {
  @IsInt()
  invoice_id: number;

  @IsNumber()
  weight?: number | 1;

  @IsNumber()
  length?: number | 1;

  @IsNumber()
  height?: number | 1;

  @IsNumber()
  width?: number | 1;
}