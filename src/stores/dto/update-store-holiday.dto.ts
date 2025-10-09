import { IsDate } from 'class-validator';

export class UpdateStoreHolidayDto {
  @IsDate()
  date: Date;
}
