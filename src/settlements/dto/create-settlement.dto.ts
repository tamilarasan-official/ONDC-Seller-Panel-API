import { Type } from 'class-transformer';
import { IsArray, IsNotEmpty, IsNumber, IsOptional, IsString, ValidateNested } from 'class-validator';

import { IsEnum } from 'class-validator';

export enum SettlementStatus {
  Draft = 'draft',
  Ready = 'ready',
  Invoiced = 'invoiced',
  DisbursementInProgress = 'disbursement_in_progress',
  PartiallySettled = 'partially_settled',
  Settled = 'settled',
  Voided = 'voided',
  Failed = 'failed',
}

export class UpdateSettlementStatusDto {
  @IsEnum(SettlementStatus)
  status: SettlementStatus;

  // Payment details - required when marking as settled
  // Bank details are accessed via store.bankDetail relationship
  @IsOptional()
  @IsString()
  settlement_reference_id?: string;

  @IsOptional()
  @IsString()
  payment_mode?: string; // NEFT, RTGS, IMPS, UPI
}

export class CreateSettlementDto {
  @IsNotEmpty()
  @IsNumber()
  @Type(() => Number)
  store_id: number;

  @IsNotEmpty()
  @IsNumber()
  @Type(() => Number)
  order_id: number;

  @IsOptional()
  @IsString()
  transaction_log_id: string;

  @IsOptional()
  @IsString()
  collector_app_id: string;

  @IsOptional()
  @IsString()
  receiver_app_id: string;

  @IsOptional()
  @IsString()
  state: string;

  @IsOptional()
  @IsString()
  order_recon_status: string;

  @IsOptional()
  @IsString()
  recon_status: string;

  @IsOptional()
  @IsString()
  counter_party: string;

  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  amount: number;

  @IsOptional()
  @IsString()
  type: string;

  @IsOptional()
  @IsString()
  status: string;
}

export class CreateStoreSettlementDetailDto {
  @IsNumber()
  orderId: number;
}

export class CreateStoreSettlementDto {
  @IsNumber()
  storeId: number;

  @IsString()
  @IsNotEmpty()
  settlement_type: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateStoreSettlementDetailDto)
  details: CreateStoreSettlementDetailDto[];
}


