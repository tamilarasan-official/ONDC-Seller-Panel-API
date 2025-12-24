import { IsBoolean, IsNotEmpty, IsNumber, IsOptional, IsString } from 'class-validator';

export class UpdateInvoiceStatusDto {
  @IsString()
  @IsNotEmpty()
  status: string;
}
export class UpdateInvoiceCancelDto {
  @IsNumber()
  order_id: number;

  @IsString()
  status: string;

  @IsOptional()
  @IsString()
  cancel_code?: string;

  @IsOptional()
  @IsBoolean()
  is_from_buyer?: boolean;
}
