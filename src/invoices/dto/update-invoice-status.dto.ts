import { IsBoolean, IsEnum, IsNotEmpty, IsNumber, IsObject, IsOptional, IsString } from 'class-validator';
import { PaymentStatus } from '../entities/invoice.entity';

export class UpdateInvoiceStatusDto {
  @IsString()
  @IsNotEmpty()
  status: string;
}

export class UpdateInvoicePaymentDto {
  @IsOptional()
  @IsEnum(PaymentStatus)
  payment_status?: PaymentStatus;

  @IsOptional()
  @IsObject()
  refund_details?: {
    method?: 'upi' | 'wallet' | 'payment gateway';
    transaction_id?: string;
    arn_rrn?: string;
    amount?: number;
    paid_by?: string;
  };
}

