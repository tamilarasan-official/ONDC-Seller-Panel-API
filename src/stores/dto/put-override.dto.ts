import {
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  OverrideState,
  OverrideReasonCode,
  MAX_TTL_SECONDS,
  MIN_TTL_SECONDS,
} from '../constants/store-state.constants';

export class PutOverrideDto {
  @IsEnum(['ONLINE', 'OFFLINE'])
  @IsNotEmpty()
  state: OverrideState;

  @IsInt()
  @Min(MIN_TTL_SECONDS)
  @Max(MAX_TTL_SECONDS)
  @IsOptional()
  @Type(() => Number)
  ttl_seconds?: number;

  @IsEnum(OverrideReasonCode)
  @IsOptional()
  reason_code?: OverrideReasonCode;

  @IsString()
  @MaxLength(200)
  @IsOptional()
  note?: string;
}

export class OverrideResponseDto {
  effective_status: 'OPEN' | 'TEMP_CLOSED' | 'CLOSED_BY_SCHEDULE' | 'CLOSED';
  expires_at: string | null; // ISO string in IST timezone (Asia/Kolkata, UTC+5:30)
  expires_at_utc: string | null; // ISO string in UTC
}

export class StoreStateResponseDto {
  effective_status: 'OPEN' | 'TEMP_CLOSED' | 'CLOSED_BY_SCHEDULE' | 'CLOSED';
  next_change_at: string | null; // ISO string in IST timezone (Asia/Kolkata, UTC+5:30)
  next_change_at_utc: string | null; // ISO string in UTC (as stored in DB)
}

