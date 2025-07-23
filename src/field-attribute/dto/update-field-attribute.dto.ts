import { PartialType } from '@nestjs/mapped-types';
import { CreateFieldAttributeDto } from './create-field-attribute.dto';
import {
  IsArray,
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  ValidateNested,
} from 'class-validator';
import { Expose, Type } from 'class-transformer';

export class UpdateFieldDto {
  @IsOptional()
  @IsNumber()
  id: number;

  @IsNotEmpty()
  field_name: string;

  @IsNotEmpty()
  field_key: string;

  @IsInt()
  type: number;

  @IsOptional()
  options?: Record<string, any> | null;

  @IsBoolean()
  is_mandatory: boolean;

  @IsBoolean()
  status: boolean;

  @IsNumber()
  @Type(() => Number)
  order: number;

  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  parent_id?: number;

}

export class UpdateFieldAttributeDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => UpdateFieldDto)
  fields: UpdateFieldDto[];

  @IsOptional()
  @IsInt()
  @Expose()
  category_id?: number;

  @IsOptional()
  @IsInt()
  @Expose()
  sub_category_id?: number;
}
