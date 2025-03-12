import { PartialType } from '@nestjs/mapped-types';
import { CreateFieldAttributeDto } from './create-field-attribute.dto';
import { IsInt, IsOptional } from 'class-validator';
import { Expose } from 'class-transformer';

export class UpdateFieldAttributeDto extends PartialType(CreateFieldAttributeDto) {
  @IsOptional()
  @IsInt()
  @Expose()
  id?: number;
}
