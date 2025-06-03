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
import { Expose, Transform, Type } from 'class-transformer';

export class FieldDto {
  @IsNotEmpty()
  field_name: string;

  @IsNotEmpty()
  field_key: string;

  @IsInt()
  @Type(() => Number)
  type: number;

  @IsOptional()
  options?: Record<string, any> | null;

  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  is_mandatory: boolean;

  @Transform(({ value }) => value === 'true' || value === true)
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
  @Type(() => Number)
  category_id: number;

  @IsOptional()
  @IsInt()
  @Expose()
  @Type(() => Number)
  sub_category_id: number;
}

export class ListFieldAttributeDto {

  @IsInt()
  @Expose()
  @Type(() => Number)
  category_id: number;

  @IsInt()
  @Expose()
  @Type(() => Number)
  sub_category_id: number;

}