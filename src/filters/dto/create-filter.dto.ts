import {
  IsArray,
  IsDateString,
  IsNumber,
  IsOptional,
  IsString,
} from 'class-validator';

export class FilterDto {
  @IsString()
  entity: string;

  @IsOptional()
  @IsArray()
  status?: string[];

  @IsOptional()
  @IsArray()
  category_id?: string[];

  @IsOptional()
  @IsString()
  group?: string;

  @IsOptional()
  @IsNumber()
  store_id?: number;

  @IsOptional()
  @IsString()
  type?: string;

  @IsOptional()
  @IsNumber()
  page?: number;

  @IsOptional()
  @IsNumber()
  limit?: number;

  @IsOptional()
  @IsDateString()
  from_date?: string;

  @IsOptional()
  @IsDateString()
  to_date?: string;

  @IsOptional()
  @IsString()
  search?: string;

  date_range?: "today" | "this_week" | "this_month";
}
