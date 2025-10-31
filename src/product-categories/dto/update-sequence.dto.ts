import { IsArray, IsNotEmpty, IsNumber, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';

class SequenceItemDto {
  @IsNumber()
  @IsNotEmpty()
  id: number;

  @IsNumber()
  @IsNotEmpty()
  sequence: number;
}

export class UpdateSequenceDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SequenceItemDto)
  @IsNotEmpty()
  items: SequenceItemDto[];
}

