import { IsInt, IsNotEmpty, Min } from 'class-validator';
import { Type } from 'class-transformer';

export class RegisterPickupByStoreDto {
  @IsInt()
  @Min(1)
  @IsNotEmpty()
  @Type(() => Number)
  store_id: number;
}
