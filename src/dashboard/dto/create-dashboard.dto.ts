// src/dashboard/dto/dashboard-overview.dto.ts

import { IsOptional, IsIn, IsISO8601 } from 'class-validator';
import { Type } from 'class-transformer';

export class DashboardOverviewDto {
  @IsOptional()
  @IsISO8601()
  start?: string;

  @IsOptional()
  @IsISO8601()
  end?: string;

  @IsOptional()
  @IsIn(['day', 'month', 'year'])
  @Type(() => String)
  groupBy: 'day' | 'month' | 'year' = 'day';
}
