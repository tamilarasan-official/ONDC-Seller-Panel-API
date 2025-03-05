import { PartialType } from '@nestjs/mapped-types';
import { CreateStoreDto, StoreConfigDto } from './create-store.dto';
import { ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';

export class UpdateStoreDto extends PartialType(CreateStoreDto) {

    @ValidateNested()
  @Type(() => StoreConfigDto)
  config?: StoreConfigDto;

}
