import { OmitType, PartialType } from '@nestjs/mapped-types';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsNotEmpty,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  ValidateIf,
  ValidateNested,
} from 'class-validator';

class MenuVariantCombinationDto {
  @IsNumber()
  @Type(() => Number)
  variant_id: number;

  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  attribute_id: number;
}

class MenuVariantDto {
  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  id?: number;

  @IsNumber()
  @Type(() => Number)
  price: number;

  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  gst_percentage: number;

  @IsOptional()
  @IsString()
  image?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => MenuVariantCombinationDto)
  combinations: MenuVariantCombinationDto[];
}

class MenuAddonDto {
  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  id?: number;

  @IsNumber()
  @Type(() => Number)
  product_id: number;

  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  is_default: boolean;
}

export class CreateMenuAddonDto {
  @ValidateIf((o) => !o.customization_category_id)
  @IsString()
  @IsNotEmpty()
  name: string;

  @ValidateIf((o) => !o.customization_category_id)
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  default: boolean;

  @ValidateIf((o) => !o.customization_category_id)
  @IsNumber()
  @Type(() => Number)
  field_type: number;

  @ValidateIf((o) => !o.customization_category_id)
  @IsNumber()
  @Type(() => Number)
  minimum: number;

  @ValidateIf((o) => !o.customization_category_id)
  @IsNumber()
  @Type(() => Number)
  maximum: number;

  @ValidateIf((o) => !!o.customization_category_id)
  @IsNumber()
  @Type(() => Number)
  customization_category_id: number;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => MenuAddonDto)
  addons: MenuAddonDto[];
}

class MenuAdditionalInformationDto {
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  spice_levels?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  frosting?: string[];

  @IsOptional()
  @IsObject()
  @Type(() => Object)
  nutritional_info?: object;
}

export class CreateMenuDto {
  @IsNumber()
  @Type(() => Number)
  store_id: number;

  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  long_description?: string;

  @IsNumber()
  @Type(() => Number)
  sub_category_id: number;

  @IsOptional()
  @IsString()
  food_type?: string;

  @IsOptional()
  @IsString()
  serving_info?: string;

  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  price?: number;

  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  gst_percentage?: number;

  @Transform(({ value }) => value === 'true' || value === true)
  @IsOptional()
  @IsBoolean()
  status?: boolean;

  @Transform(({ value }) => value === 'true' || value === true)
  @IsOptional()
  @IsBoolean()
  have_variant?: boolean;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => MenuVariantDto)
  variants?: MenuVariantDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateMenuAddonDto)
  addon_groups?: CreateMenuAddonDto[];

  @ValidateNested()
  @Type(() => MenuAdditionalInformationDto)
  additional_information?: MenuAdditionalInformationDto;

  @IsOptional()
  @ApiPropertyOptional({ type: 'string', format: 'binary', isArray: true })
  thumbnail_image?: string;

  @IsOptional()
  @ApiPropertyOptional({ type: 'string', format: 'binary', isArray: true })
  images?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @Transform(({ value }) => {
    // Handle string values (from form data)
    if (typeof value === 'string') {
      // Trim and handle empty strings
      const trimmed = value.trim();
      if (trimmed === '' || trimmed === '[]' || trimmed === '"[]"') {
        return [];
      }
      try {
        // Try to parse as JSON
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          // Return empty array if parsed array is empty, otherwise convert to numbers
          return parsed.length === 0 ? [] : parsed.map(id => Number(id));
        }
        return [];
      } catch (e) {
        // If parsing fails, return empty array for clearing
        return [];
      }
    }
    // If already an array, return as is (convert to numbers if not empty)
    if (Array.isArray(value)) {
      return value.length === 0 ? [] : value.map(id => Number(id));
    }
    // If value is undefined or null, return undefined (optional field)
    if (value === undefined || value === null) {
      return undefined;
    }
    return value;
  })
  @IsArray()
  @ValidateIf((o, value) => value !== undefined && Array.isArray(value) && value.length > 0)
  @IsNumber({}, { each: true })
  product_timing_ids?: number[];
}

export class UpdateMenuDto {
  @IsOptional()
  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  long_description?: string;

  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  sub_category_id: number;

  @IsOptional()
  @IsString()
  food_type?: string;

  @IsOptional()
  @IsString()
  serving_info?: string;

  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  price?: number;

  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  gst_percentage?: number;

  @Transform(({ value }) => value === 'true' || value === true)
  @IsOptional()
  @IsBoolean()
  status?: boolean;

  @Transform(({ value }) => value === 'true' || value === true)
  @IsOptional()
  @IsBoolean()
  have_variant?: boolean;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => MenuVariantDto)
  variants?: MenuVariantDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateMenuAddonDto)
  addon_groups?: CreateMenuAddonDto[];

  @IsOptional()
  @ValidateNested()
  @Type(() => MenuAdditionalInformationDto)
  additional_information?: MenuAdditionalInformationDto;

  @IsOptional()
  @ApiPropertyOptional({ type: 'string', format: 'binary', isArray: true })
  images?: string[];

  @IsOptional()
  @Transform(({ value }) => {
    // Handle string values (from form data)
    if (typeof value === 'string') {
      // Trim and handle empty strings
      const trimmed = value.trim();
      if (trimmed === '' || trimmed === '[]' || trimmed === '"[]"') {
        return [];
      }
      try {
        // Try to parse as JSON
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          // Return parsed array (empty or with values)
          return parsed;
        }
        return [];
      } catch (e) {
        // If parsing fails, treat as single value or empty array
        return trimmed === '' ? [] : [trimmed];
      }
    }
    // If already an array, return as is
    if (Array.isArray(value)) {
      return value;
    }
    // If value is undefined or null, return undefined (optional field)
    if (value === undefined || value === null) {
      return undefined;
    }
    return value;
  })
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @Transform(({ value }) => {
    // Handle string values (from form data)
    if (typeof value === 'string') {
      // Trim and handle empty strings
      const trimmed = value.trim();
      if (trimmed === '' || trimmed === '[]' || trimmed === '"[]"') {
        return [];
      }
      try {
        // Try to parse as JSON
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          // Return empty array if parsed array is empty, otherwise convert to numbers
          return parsed.length === 0 ? [] : parsed.map(id => Number(id));
        }
        return [];
      } catch (e) {
        // If parsing fails, return empty array for clearing
        return [];
      }
    }
    // If already an array, return as is (convert to numbers if not empty)
    if (Array.isArray(value)) {
      return value.length === 0 ? [] : value.map(id => Number(id));
    }
    // If value is undefined or null, return undefined (optional field)
    if (value === undefined || value === null) {
      return undefined;
    }
    return value;
  })
  @IsArray()
  @ValidateIf((o, value) => value !== undefined && Array.isArray(value) && value.length > 0)
  @IsNumber({}, { each: true })
  product_timing_ids?: number[];
}

export class MenuListDto {
  @IsNumber()
  @Type(() => Number)
  store_id: number;

  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  category_id?: number;

  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  sub_category_id?: number;
}
