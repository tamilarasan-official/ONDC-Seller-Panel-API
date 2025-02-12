import { DeepPartial } from 'typeorm';
import { ProductCategory } from '../entities/product-category.entity';
import {
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
} from 'class-validator';
import { Transform } from 'class-transformer';

export class CreateProductCategoryDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @Transform(({ value }) => parseInt(value, 10), { toClassOnly: true })
  @IsInt()
  categoryId?: number;

  @IsOptional()
  parentCategory?: DeepPartial<ProductCategory>;

  @IsOptional()
  @IsString()
  icon?: string;

  @IsOptional()
  @IsBoolean()
  status?: boolean;
}
