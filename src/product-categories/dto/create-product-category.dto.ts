import { DeepPartial } from 'typeorm';
import { ProductCategory } from '../entities/product-category.entity';
import {
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';

export class CreateProductCategoryDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @Transform(({ value }) => parseInt(value, 10), { toClassOnly: true })
  @IsInt()
  @Type(() => Number)
  categoryId?: number;

  @IsOptional()
  parentCategory?: DeepPartial<ProductCategory>;

  @IsOptional()
  @IsString()
  icon?: string;

  @Transform(({ value }) => value === 'true' || value === true)
  @IsOptional()
  @IsBoolean()
  status?: boolean;
}
