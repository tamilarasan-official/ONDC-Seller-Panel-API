import { IsInt, IsOptional, IsString, ValidateIf, Matches } from 'class-validator';
import { Type } from 'class-transformer';

export enum StoreOverallKpiFilter {
  Today = 'today',
  ThisWeek = 'this_week',
  ThisMonth = 'this_month',
  Last7Days = 'last_7_days',
  Last30Days = 'last_30_days',
  Selection = 'selection',
}

export class StoreOverallKpiQueryDto {
  @IsString()
  filter: string; // today | this_week | this_month | last_7_days | last_30_days | selection

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  store_id?: number;

  @ValidateIf(o => o.filter === StoreOverallKpiFilter.Selection)
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'from_date must be in YYYY-MM-DD format',
  })
  from_date?: string; // YYYY-MM-DD (required when filter = selection)

  @ValidateIf(o => o.filter === StoreOverallKpiFilter.Selection)
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'to_date must be in YYYY-MM-DD format',
  })
  to_date?: string; // YYYY-MM-DD (required when filter = selection)

  /** Comma-separated store IDs for super users to scope overall KPIs (e.g. "1,2,3"). */
  @IsOptional()
  @IsString()
  store_ids?: string;
}

