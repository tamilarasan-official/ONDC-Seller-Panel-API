import { Type } from 'class-transformer';
import { IsDateString, IsOptional, IsInt, Min, Max } from 'class-validator';

export class TaxReportsQueryDto {
  @IsDateString()
  from: string;

  /** Inclusive calendar end date (YYYY-MM-DD); API uses [from 00:00 UTC, to+1day 00:00 UTC). */
  @IsDateString()
  to: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(500)
  limit?: number = 50;
}
