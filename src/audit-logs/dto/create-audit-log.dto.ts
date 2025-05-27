import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsNumber, IsOptional, IsString } from 'class-validator';

export class CreateAuditLogDto {
  @IsString()
  type: string;

  @IsNumber()
  @Type(() => Number)
  store_id: number;

  @IsNumber()
  @Type(() => Number)
  order_id: number;

  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  invoice_id?: number;

  @IsNumber()
  @Type(() => Number)
  status: string;

  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  is_read: boolean = false;
}
