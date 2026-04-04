import { IsString, Matches } from 'class-validator';

/** Date range only (full Excel export, no pagination). */
export class TaxReportsCombinedExportQueryDto {
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  from: string;

  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  to: string;
}
