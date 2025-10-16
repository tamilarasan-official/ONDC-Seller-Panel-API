import { IsEnum, IsNotEmpty, IsNumber, IsString } from 'class-validator';
import { SettledByType } from '../entities/order-settlement.entity';

export class OrderSettlementDto {
  @IsString()
  @IsNotEmpty()
  payment_type: string;

  @IsNumber()
  order_id: number;

  @IsEnum(SettledByType)
  settled_by_type: SettledByType;

  @IsNumber()
  charges: number;

  @IsNumber()
  gross: number;

  @IsNumber()
  adjustment: number;

  @IsNumber()
  net_payout: number;

  // Detailed breakdown of charges
  @IsNumber()
  tcs_amount: number;

  @IsString()
  settlement_status: string;

  @IsString()
  settled_by: string;
}
