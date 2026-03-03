/**
 * Shiprocket delivery tracking webhook payload (flexible structure).
 * Verify with x-api-key; lookup invoice by order_id / shipment_id (delivery_reference_id).
 */
import { IsOptional, IsString, IsNumber, IsObject } from 'class-validator';

export class ShiprocketTrackingWebhookDto {
  @IsOptional()
  @IsNumber()
  order_id?: number;

  @IsOptional()
  @IsString()
  shipment_id?: string;

  @IsOptional()
  @IsString()
  awb_code?: string;

  @IsOptional()
  @IsString()
  current_status?: string;

  @IsOptional()
  @IsString()
  status?: string;

  @IsOptional()
  @IsObject()
  rider_data?: {
    name?: string;
    phone?: string;
    vehicle_number?: string;
  };

  @IsOptional()
  @IsString()
  pickup_otp?: string;

  @IsOptional()
  @IsString()
  drop_otp?: string;

  @IsOptional()
  @IsString()
  estimated_delivery_time?: string;
}
