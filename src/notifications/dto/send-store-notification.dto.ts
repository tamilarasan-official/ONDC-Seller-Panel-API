import {
  IsString,
  IsOptional,
  IsObject,
  IsArray,
  IsNumber,
  IsNotEmpty,
  ValidateIf,
} from 'class-validator';
import { Type } from 'class-transformer';

export class SendStoreNotificationDto {
  @ValidateIf((o) => !o.store_ids)
  @IsNumber()
  @IsNotEmpty()
  @Type(() => Number)
  store_id?: number;

  @ValidateIf((o) => !o.store_id)
  @IsArray()
  @IsNumber({}, { each: true })
  @Type(() => Number)
  store_ids?: number[];

  @IsString()
  @IsNotEmpty()
  title: string;

  @IsString()
  @IsNotEmpty()
  body: string;

  @IsString()
  @IsOptional()
  icon?: string;

  @IsString()
  @IsOptional()
  click_action?: string;

  @IsString()
  @IsNotEmpty()
  type: string;

  @IsObject()
  @IsOptional()
  data?: any;
}
