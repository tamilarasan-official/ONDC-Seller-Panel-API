import { Type } from 'class-transformer';
import {
  IsArray,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
} from 'class-validator';
import { Role } from 'src/roles/entities/role.entity';
import { Store } from 'src/stores/entities/store.entity';

export class CreateUserDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @IsString()
  @IsNotEmpty()
  email: string;

  @IsOptional()
  @IsString()
  phone_number: string;

  @IsOptional()
  @IsArray({ each: false })
  @IsNumber()
  @Type(() => Number)
  stores: number[];

  @IsOptional()
  @Type(() => Number)
  role: number;
}
