import {
  IsArray,
  IsNotEmpty,
  IsString,
  ValidateNested,
  ArrayNotEmpty,
} from 'class-validator';
import { UpdateStoreAvailableDayDto } from './update-store-available-day.dto';
import { UpdateStoreHolidayDto } from './update-store-holiday.dto';
import { Type } from 'class-transformer';

export class UpdateStoreTimingDto {
  @IsNotEmpty()
  @IsString()
  opening_time?: string;

  @IsNotEmpty()
  @IsString()
  closing_time?: string;

  @IsArray()
  @ArrayNotEmpty({ message: 'Available days must not be empty.' })
  @Type(() => UpdateStoreAvailableDayDto)
  available_days: Array<UpdateStoreAvailableDayDto>;

  @IsArray()
  @ArrayNotEmpty({ message: 'Holidays must not be empty.' })
  @Type(() => UpdateStoreHolidayDto)
  holidays: Array<UpdateStoreHolidayDto>;
}
