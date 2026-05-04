import {
  IsArray,
  IsDateString,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
} from 'class-validator';
import { PaymentStatus } from 'src/invoices/entities/invoice.entity';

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

  @IsOptional()
  @IsEnum(PaymentStatus)
  payment_status?: PaymentStatus;

  @IsOptional()
  @IsString()
  exclude_payment_status?: string | string[];

  date_range?: "today" | "this_week" | "this_month";
}
