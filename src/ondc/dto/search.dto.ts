import { Type } from 'class-transformer';
import {
  IsArray,
  IsNumber,
  IsOptional,
  IsString,
  IsDateString,
  Matches,
} from 'class-validator';

/** UTC wall-clock datetime, e.g. 2026-04-12 08:22:37 */
export const STORE_SEARCH_DATETIME_REGEX =
  /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/;

const STORE_SEARCH_DATETIME_MESSAGE =
  'must be UTC in format YYYY-MM-DD HH:mm:ss (e.g. 2026-04-12 08:22:37)';

export class StoreSearchDto {
  @IsOptional()
  @IsString()
  domain: string;

  @IsOptional()
  @IsString()
  category?: string;

  @IsString()
  @IsOptional()
  partner_code: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  city?: string[];

  @IsOptional()
  @IsArray()
  @IsNumber({}, { each: true })
  id?: number[];

  @IsOptional()
  @IsString()
  pincode?: string;

  @IsOptional()
  @IsDateString()
  last_updated_at?: string;

  @IsOptional()
  @IsString()
  @Matches(STORE_SEARCH_DATETIME_REGEX, {
    message: `start_time ${STORE_SEARCH_DATETIME_MESSAGE}`,
  })
  start_time?: string;

  @IsOptional()
  @IsString()
  @Matches(STORE_SEARCH_DATETIME_REGEX, {
    message: `end_time ${STORE_SEARCH_DATETIME_MESSAGE}`,
  })
  end_time?: string;
}

export class ProductSearchDto {
  @IsNumber()
  @Type(() => Number)
  store_id: number;

  @IsOptional()
  @IsDateString()
  last_updated_at?: string;

  @IsOptional()
  @IsArray()
  product_ids?: [];
}
