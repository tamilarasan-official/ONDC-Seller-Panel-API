import { IsBoolean, IsDateString, IsOptional } from 'class-validator';
import { Transform } from 'class-transformer';

export class PlaystoreReviewReportQueryDto {
  @IsDateString(
    {},
    { message: 'from_date must be a valid ISO date (YYYY-MM-DD)' },
  )
  from_date: string;

  @IsDateString(
    {},
    { message: 'to_date must be a valid ISO date (YYYY-MM-DD)' },
  )
  to_date: string;

  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  downloadable?: boolean;
}
