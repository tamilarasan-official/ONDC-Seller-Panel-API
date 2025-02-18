import { IsInt, IsOptional, IsString } from 'class-validator';

export class UpdateStoreAvailableDayDto {
  @IsOptional() 
  @IsInt()
  day: string;
}