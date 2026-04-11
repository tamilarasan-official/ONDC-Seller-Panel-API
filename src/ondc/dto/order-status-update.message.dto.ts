import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';

/** Order lifecycle status from adapter → seller. */
export const ONDC_ORDER_STATUS_VALUES = [
  'created',
  'part-billed',
  'billed',
  'part-shipped',
  'shipped',
  'part-completed',
  'cancelled',
] as const;
export type OndcOrderStatus = (typeof ONDC_ORDER_STATUS_VALUES)[number];

/**
 * Fulfillment / logistics line status (wire key may use `fullfillment_status` spelling).
 */
export const ONDC_FULFILLMENT_STATUS_VALUES = [
  'pending',
  'billed',
  'packed',
  'agent assigned',
  'out for pickup',
  'pickup failed',
  'picked',
  'in transit',
  'at destination hub',
  'out for delivery',
  'delivery failed',
  'delivered',
  'rto-initiated',
  'rto-disposed',
  'rto-delivered',
  'cancelled',
  'return_initiated',
  'return_approved',
  'return_rejected',
  'return_delivered',
  'liquidated',
] as const;
export type OndcFulfillmentStatus = (typeof ONDC_FULFILLMENT_STATUS_VALUES)[number];

export const ONDC_INVOICE_TYPE_VALUES = ['bill', 'cancel', 'return'] as const;
export type OndcInvoiceType = (typeof ONDC_INVOICE_TYPE_VALUES)[number];

export class OrderStatusUpdateInvoiceItemDto {
  @IsString()
  id: string;

  @IsNumber()
  @Type(() => Number)
  quantity: number;
}

export class OrderStatusUpdateInvoiceDto {
  @IsString()
  id: string;

  @IsString()
  @IsIn([...ONDC_INVOICE_TYPE_VALUES])
  type: OndcInvoiceType;

  @IsArray()
  @ValidateNested({ each: true })
  @ArrayMinSize(1)
  @Type(() => OrderStatusUpdateInvoiceItemDto)
  items: OrderStatusUpdateInvoiceItemDto[];
}

/** Canonical adapter payload for ONDC order / fulfillment updates. */
export class OndcOrderStatusUpdatePayloadDto {
  @IsString()
  store_id: string;

  @IsString()
  order_id: string;

  @IsString()
  seller_order_id: string;

  @IsString()
  @IsIn([...ONDC_ORDER_STATUS_VALUES])
  order_status: OndcOrderStatus;

  /**
   * Partner field name in payloads (common misspelling of "fulfillment").
   * Prefer {@link fulfillment_status} when emitting new messages.
   */
  @IsOptional()
  @IsString()
  @IsIn([...ONDC_FULFILLMENT_STATUS_VALUES])
  fullfillment_status?: OndcFulfillmentStatus;

  @IsOptional()
  @IsString()
  @IsIn([...ONDC_FULFILLMENT_STATUS_VALUES])
  fulfillment_status?: OndcFulfillmentStatus;

  @IsArray()
  @ValidateNested({ each: true })
  @ArrayMinSize(1)
  @Type(() => OrderStatusUpdateInvoiceDto)
  invoices: OrderStatusUpdateInvoiceDto[];
}

/**
 * RMQ body: structured adapter payload, or any legacy object (e.g. `event` + `data`).
 * Consumed by {@link OndcService.handleOrderStatusUpdate}; normalization in
 * {@link OndcService.normalizeOrderStatusPayload}.
 */
export type OndcOrderStatusUpdateMessage =
  | OndcOrderStatusUpdatePayloadDto
  | Record<string, unknown>;
