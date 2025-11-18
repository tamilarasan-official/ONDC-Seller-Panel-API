import { PartialType } from '@nestjs/mapped-types';
import { CreateStoreDto, StoreConfigDto, StoreAddressDto } from './create-store.dto';
import { ValidateNested, IsOptional, IsString } from 'class-validator';
import { Type } from 'class-transformer';

export class UpdateStoreDto extends PartialType(CreateStoreDto) {
  @IsOptional()
  @IsString()
  display_name?: string;

  @IsOptional()
  @IsString()
  fssai_no?: string;
  
  @ValidateNested()
  @Type(() => StoreConfigDto)
  config?: StoreConfigDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => StoreAddressDto)
  address?: StoreAddressDto;
}
