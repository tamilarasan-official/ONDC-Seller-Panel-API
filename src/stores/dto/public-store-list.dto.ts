import { IsLatitude, IsLongitude, IsNumber, IsOptional, IsString, Min, IsArray, ValidateNested, ArrayMinSize, IsBoolean, IsEnum } from 'class-validator';
import { Type } from 'class-transformer';

export enum SortBy {
  DISTANCE = 'distance',
  NAME = 'name',
  STATUS = 'status',
  ZONE_ID = 'zone_id',
}

export class ZoneDto {
  @IsNumber()
  @Type(() => Number)
  zone_id: number; // Zone identifier (mandatory)

  @IsLatitude()
  @IsNumber()
  @Type(() => Number)
  latitude: number;

  @IsLongitude()
  @IsNumber()
  @Type(() => Number)
  longitude: number;

  @IsNumber()
  @Min(0)
  @Type(() => Number)
  radius: number; // Radius in kilometers
}

export class GetZoneBasedStoresDto {
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => ZoneDto)
  zones: ZoneDto[];

  @IsOptional()
  @IsArray()
  @IsNumber({}, { each: true })
  @Type(() => Number)
  zone_ids?: number[]; // Filter by zone IDs

  @IsOptional()
  @IsString()
  org?: string; // Organization code (defaults to 'tazty')

  // Sorting
  @IsOptional()
  @IsEnum(SortBy)
  sort_by?: SortBy; // Sort field (defaults to 'distance')

  // Filters
  @IsOptional()
  @IsString()
  status?: string; // Filter by store status (e.g., 'active', 'inactive')

  @IsOptional()
  @IsString()
  food_type?: string; // Filter by food type (e.g., 'veg', 'non-veg')

  @IsOptional()
  @IsBoolean()
  @Type(() => Boolean)
  buyer_app_enabled?: boolean; // Filter by buyer app enabled status

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Type(() => Number)
  max_distance?: number; // Maximum distance in km

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Type(() => Number)
  min_distance?: number; // Minimum distance in km
}

export class ZoneBasedStoreDto {
  id: number;
  display_name: string;
  logo: string;
  food_type: string;
  delivery_tat: string;
  latitude: number;
  longitude: number;
  formatted_address: string;
  is_ondc_enabled: boolean;
  status: string;
  distance?: number; // Distance in kilometers
  zone_id?: number; // Zone ID that the store belongs to (matches the zone_id from request)
}

export class ZoneDetailsDto {
  zone_id: number;
  latitude: number;
  longitude: number;
  radius: number;
  store_count: number;
}

export class DistanceRangeDto {
  range: string; // e.g., "0-5", "5-10", "10-15", "15+"
  count: number;
}

export class ZoneBasedStoresSummaryDto {
  total_stores: number;
  total_zones_searched: number;
  zones_filtered: number[] | null;
  zones_with_stores: number; // Number of zones that have at least one store
  coverage_percentage: number; // Percentage of zones with stores
  stores_per_zone: Record<number, number>;
  zone_details: ZoneDetailsDto[]; // Detailed zone information
  stores_by_status: Record<string, number>;
  stores_by_food_type: Record<string, number>; // Breakdown by food type
  ondc_enabled_count: number;
  ondc_disabled_count: number;
  distance_statistics: {
    average: number | null;
    closest: number | null;
    farthest: number | null;
  };
  distance_ranges: DistanceRangeDto[]; // Stores grouped by distance ranges
  performance: {
    query_time_ms: number; // Query execution time in milliseconds
  };
  filters_applied: {
    zone_ids?: number[];
    status?: string;
    food_type?: string;
    is_ondc_enabled?: boolean;
    max_distance?: number;
    min_distance?: number;
  };
}

export class ZoneBasedStoresResponseDto {
  stores: ZoneBasedStoreDto[];
  summary: ZoneBasedStoresSummaryDto;
}

