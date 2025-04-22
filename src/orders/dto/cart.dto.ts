import {
  IsArray,
  IsBoolean,
  IsEmail,
  IsNotEmpty,
  IsNumber,
  IsObject,
  IsString,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

class CartItemsDto {
  @IsNumber()
  @Type(() => Number)
  @IsNotEmpty()
  product_id: number;

  @IsNumber()
  @Type(() => Number)
  @IsNotEmpty()
  quantity: number;
}

class UserDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @IsEmail()
  @IsNotEmpty()
  email: string;

  @IsString()
  @IsNotEmpty()
  phone: string;
}

export class CartDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CartItemsDto)
  items: CartItemsDto[];

  @IsNumber()
  @Type(() => Number)
  @IsNotEmpty()
  store_id: number;

  @IsObject()
  @ValidateNested()
  @Type(() => UserDto)
  user: UserDto;

  @IsBoolean()
  @IsNotEmpty()
  apply: boolean;
}
