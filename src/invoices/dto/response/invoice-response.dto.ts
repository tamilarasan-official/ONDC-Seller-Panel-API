import { CustomerResponseDto } from 'src/customers/dto/response/customer-response.dto';
import { OrderCancelReasonResponseDto } from 'src/order-cancel-reasons/dto/response/order-cancel-reason-response.dto';
import { OrderReturnReasonResponseDto } from 'src/order-return-reasons/dto/response/order-return-reason-response.dto';
import { ShippingAddressResponseDto } from 'src/orders/dto/response/order-response.dto';
import { AuditLogResponseDto } from 'src/audit-logs/dto/response/audit-log-response.dto';

class customer {
  id: number;
  name: string;
  email: string;
  phone: string;
}

class AddressResponseDto {
  name: string;
  email: string;
  phone: string;
  address1: string;
  address2: string;
  address3: string;
}

export class SlaInfo {
  /** true if SLA was breached, false if met or not yet determinable */
  status: boolean;
  /** Agreed SLA from invoice.preparation_time, converted to minutes */
  agreed_mins: number | null;
  /** Timestamp when the bill invoice was created */
  billed_at: Date | null;
  /** Timestamp when the invoice was first packed (null if not yet packed) */
  packed_at: Date | null;
  /** Human-readable duration from billed_at to packed_at e.g. "1hr 30mins", "45mins" (null if not yet packed) */
  interval_time: string | null;
}

export class DeliveryTimeInfo {
  /** Timestamp when agent was assigned */
  assigned_at: Date | null;
  /** Timestamp when order was delivered */
  delivered_at: Date | null;
  /** Human-readable duration from agent-assigned to delivered e.g. "25 mins", "1 hr 10 mins" (null if either event is missing) */
  interval_time: string | null;
}

export class InvoiceResponseDto {
  id: number;
  order_id: number;
  code: string;
  customer: customer;
  billing_address: AddressResponseDto;
  shipping_address: AddressResponseDto;
  store: object;
  payment_method: string;
  invoice_date: Date;
  instructions: string;
  type: string;
  status: string;
  /** Invoice payment/refund status (paid, refunded, partially_refunded, pending). */
  payment_status: string;
  sub_total: number;
  tax_amount: number;
  discount_amount: number;
  cgst: number;
  sgst: number;
  shipping_charge: number;
  tip_amount: number;
  total_amount: number;
  cancel_reason?: OrderCancelReasonResponseDto | null;
  items: InvoiceItemResponseDto[];
  external_reference_value: string;
  is_from_buyer: boolean;
  timeline: AuditLogResponseDto[];
  preparation_time?: string;
  delivery_reference_id?: string;
  tracking_id?: string;
  agent_details?: any;
  store_config?: {
    id: number;
    name: string;
    config: {
      delivery_charge_type: number | null;
    };
  } | null;
  pickup_code: string;
  delivery_code: string;
  platform_fee_tax: number;
  delivery_fee_tax: number;
  platform_fee: number;
  total_gross_amount: number;
  sla: SlaInfo;
  delivery_time: DeliveryTimeInfo;
}

export class InvoiceItemResponseDto {
  id: number;
  invoice_id: number;
  order_item_id: number;
  product_type: string;
  product_id: number | string;
  product_name: string;
  quantity: number;
  original_price: number;
  price: number;
  discount_type: string;
  discount_value: number;
  is_gst_inclusive: boolean;
  gst_percentage: number;
  total_price: number;
  return_reason: OrderReturnReasonResponseDto | null;
  ttl_approval: string;
  ttl_reverseqc: string;
  return_image: string;
}

export class InvoiceListResponseDto {
  id: number;
  order_id: number;
  order_code: string;
  external_order_id: string;
  customer: customer;
  billing_address: AddressResponseDto;
  shipping_address: AddressResponseDto;
  payment_method: string;
  payment_status: string;
  invoice_date: Date;
  total_amount: number;
  instructions: string;
  status: string;
  type: string;
  sub_total: number;
  tax_amount: number;
  discount_amount: number;
  cgst: number;
  sgst: number;
  shipping_charge: number;
  tip_amount: number;
  delivery_fee_tax: number;
  items: InvoiceItemResponseDto[];
  cancel_reason?: OrderCancelReasonResponseDto | null;
  preparation_time?: string;
  delivery_reference_id?: string;
  tracking_id?: string;
  agent_details?: any;
  store?: {
    id: number;
    name: string;
    config: {
      delivery_charge_type: number | null;
    };
    address: StoreAddressDto | null;
  } | null;
  pickup_code: string;
  delivery_code: string;
  isPacked: boolean;
  total_gross_amount: number;
  sla: SlaInfo;
  delivery_time: DeliveryTimeInfo;
}

export interface StoreAddressDto {
  id: number;
  address_line_1: string;
  address_line_2?: string;
  address_line_3: string;
  city: string;
  state: string;
  pincode: string;
  latitude?: number;
  longitude?: number;
  phone_number: string;
}