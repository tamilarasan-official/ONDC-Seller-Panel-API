import { IsBoolean, IsEnum, IsNotEmpty, IsNumber, IsObject, IsOptional, IsString, ValidateIf } from 'class-validator';
import { PaymentStatus } from '../entities/invoice.entity';
import { Transform, Type } from 'class-transformer';

export class UpdateInvoiceStatusDto {
  @IsString()
  @IsNotEmpty()
  status: string;

  @ValidateIf(o => o.status === 'cancelled')
  @IsNumber()
  @Type(() => Number)
  @IsNotEmpty({ message: 'cancel_reason_id is required when cancelling invoice' })
  cancel_reason_id?: number;
  
  @ValidateIf(o => o.status === 'cancelled')
  @IsString()
  @IsOptional()
  cancel_reason_text?: string;

  @Transform(({ value }) => value === 'true' || value === true)
  @IsOptional()
  @IsBoolean()
  cancel_entire_order?: boolean;

  @Transform(({ value }) => value === 'true' || value === true)
  @IsOptional()
  @IsBoolean()
  is_reassignment: boolean = false;
  
}

export class UpdateInvoicePaymentDto {
  @IsNotEmpty()
  @IsObject()
  refund_details?: {
    method?: 'upi' | 'wallet' | 'payment gateway';
    transaction_id?: string;
    arn_rrn?: string;
    amount?: number;
  };
}

