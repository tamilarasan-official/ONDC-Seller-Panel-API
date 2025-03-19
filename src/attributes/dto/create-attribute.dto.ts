import { Transform, Type } from 'class-transformer';
import {
  ArrayNotEmpty,
  IsArray,
  IsBoolean,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
} from 'class-validator';

export class CreateAttributeDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @IsString()
  @IsNotEmpty()
  display_name: string;

  @IsNumber()
  @Type(() => Number)
  @IsNotEmpty()
  type: number;

  @Transform(({ value }) => value === 'true' || value === true)
  @IsOptional()
  @IsBoolean()
  status: boolean;

  @IsArray()
  @IsOptional()
  @ArrayNotEmpty({ message: 'Variants cannot be empty if provided' })
  @IsString({ each: true })
  variants?: string[];
}
