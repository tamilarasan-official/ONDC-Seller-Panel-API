import {
  IsString,
  IsBoolean,
  IsInt,
  IsOptional,
  IsJSON,
  IsObject,
  IsNotEmpty,
  IsArray,
  ValidateNested,
} from 'class-validator';
import { Expose, Type } from 'class-transformer';

export class FieldDto {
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
}

export class CreateFieldAttributeDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => FieldDto)
  fields: FieldDto[];

  @IsInt()
  @Expose()
  category_id: number;
}
