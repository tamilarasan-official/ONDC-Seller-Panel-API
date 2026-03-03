import { IsNumber, IsString, IsOptional, Min, Max, IsNotEmpty } from 'class-validator';
import { Type } from 'class-transformer';

export class ShiprocketServiceabilityQueryDto {
  @IsNotEmpty({ message: 'pickup_postcode is required' })
  @IsString()
  pickup_postcode: string;

  @IsNotEmpty({ message: 'delivery_postcode is required' })
  @IsString()
  delivery_postcode: string;

  @IsNotEmpty({ message: 'lat_from is required' })
  @IsNumber()
  @Type(() => Number)
  lat_from: number;

  @IsNotEmpty({ message: 'long_from is required' })
  @IsNumber()
  @Type(() => Number)
  long_from: number;

  @IsNotEmpty({ message: 'lat_to is required' })
  @IsNumber()
  @Type(() => Number)
  lat_to: number;

  @IsNotEmpty({ message: 'long_to is required' })
  @IsNumber()
  @Type(() => Number)
  long_to: number;

  @IsOptional()
  @Type(() => Number)
  @Min(1)
  @Max(4)
  mode_of_transport?: number; // 2/3/4 wheeler
}
