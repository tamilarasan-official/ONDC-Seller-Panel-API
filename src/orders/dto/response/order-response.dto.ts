import { CustomerResponseDto } from 'src/customers/dto/response/customer-response.dto';

export class OrderListResponseDto {
  id: number;
  order_date: Date;
  total_amount: number;
  status: string;
  payment_method: string;
  order_through: string;
  delivery_type: string;
  payment_status: string;
  preparation_time: string;
  external_order_id: string;
  tax_amount: number;
  discount_amount: number;
  sub_total: number;
  shipping_charge: number;
  cgst: number;
  sgst: number;
  igst: number;
  customer: CustomerResponseDto;
  order_items: OrderItemResponseDto[];
}

export class ShippingAddressResponseDto {
  id: number;
  address1: string;
  address2: string;
  address3: string;
  city: string;
  state: string;
  pincode: string;
}

export class OrderItemResponseDto {
  id: number;
  product_id: number | string;
  product_image: string;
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
  customer: CustomerResponseDto;
  store_data: object;
  order_items: OrderItemResponseDto[];
  order_through: string;
  delivery_type: string;
  payment_status: string;
  payment_method: string;
  external_order_id: string;
  preparation_time: string;
  tax_amount: number;
  discount_amount: number;
  sub_total: number;
  shipping_charge: number;
  cgst: number;
  sgst: number;
  igst: number;
  total_amount: number;
  shipping_address: ShippingAddressResponseDto;
}
