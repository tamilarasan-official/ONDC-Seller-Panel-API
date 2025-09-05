// src/dashboard/dto/dashboard-overview.dto.ts

import { IsOptional, IsIn, IsISO8601 } from 'class-validator';
import { Type } from 'class-transformer';

export class CreateDashboardDto {
  @IsOptional()
  @IsISO8601()
  start?: string;

  @IsOptional()
  @IsISO8601()
  end?: string;

  @IsOptional()
  @IsIn(['day', 'week', 'month', 'year'])
  @Type(() => String)
  groupBy: 'day' | 'week' | 'month' | 'year' = 'day';
}
