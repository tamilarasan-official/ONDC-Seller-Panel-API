import { Address } from 'aws-sdk/clients/ses';
import { CustomerResponseDto } from 'src/customers/dto/response/customer-response.dto';

class customer {
  id: number;
  name: string;
  email: string;
  phone: string;
}
export class OrderListResponseDto {
  id: number;
  order_code: string;
  order_date: Date;
  total_amount: number;
  status: string;
  payment_method: string;
  order_through: string;
  delivery_type: string;
  payment_status: string;
  invoice_payment_status: string;
  preparation_time: string;
  instructions: string;
  external_order_id: string;
  tax_amount: number;
  discount_amount: number;
  sub_total: number;
  shipping_charge: number;
  tip_amount: number;
  delivery_fee_tax: number;
  cgst: number;
  sgst: number;
  igst: number;
  customer: customer;
  order_items: OrderItemResponseDto[];
  shipping_address: AddressResponseDto;
  billing_address: AddressResponseDto;
  store?: {
    id: number;
    name: string;
    config: {
      delivery_charge_type: number;
    };
    address: StoreAddressDto | null;
  };
  total_gross_amount: number;
  /** From primary bill invoice when present (same source as pickup/delivery in invoice flows). */
  pickup_code: string | null;
  delivery_code: string | null;
}

export class ShippingAddressResponseDto {
  id: number;
  address1: string;
  address2: string;
  address3: string;
  city: string;
  state: string;
  pincode: string;
  gps: string;
}

class AddressResponseDto {
  name: string;
  email: string;
  phone: string;
  address1: string;
  address2: string;
  address3: string;
  gps: string;
}

export class OrderItemResponseDto {
  id: number;
  product_id: number | string;
  product_image: string | undefined;
  product_name: string;
  product_type: string;
  quantity: number;
  original_price: number;
  price: number;
  discount_type: string;
  discount_value: number;
  gst_price: number;
  gst_percentage: number;
  total_price: number;
  is_gst_inclusive: boolean;
  billed_quantity: number;
  cancelled_quantity: number;
  returned_quantity: number;
  return_window: number;
  is_returnable: boolean;
  is_cancellable: boolean;
}

export class OrderResponseDto {
  id: number;
  order_code: string;
  order_date: string;
  status: string;
  customer: customer;
  shipping_address: AddressResponseDto;
  billing_address: AddressResponseDto;
  store_data: object;
  order_items: OrderItemResponseDto[];
  order_through: string;
  delivery_type: string;
  payment_status: string;
  payment_method: string;
  external_order_id: string;
  preparation_time: string;
  instructions: string;
  tax_amount: number;
  discount_amount: number;
  sub_total: number;
  shipping_charge: number;
  tip_amount: number;
  cgst: number;
  sgst: number;
  igst: number;
  total_amount: number;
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
