import { CustomerResponseDto } from "src/customers/dto/response/customer-response.dto";
import { ProductListResponseDto } from "src/products/dto/response/product-response.dto";

export class OrderListResponseDto {
    id: number;
    order_date: Date;
    total_amount: number;
    status: string;
    payment_method: string;
    customer: CustomerResponseDto;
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
    product_id: number;
    product_name: string;
    quantity: number;
    original_price: number;
    price: number;
    discount: number;
    gst_price: number;
    gst_percentage: number;
    is_gst_inclusive: boolean;
    total_price: number;
    billed_quantity: number;
    cancelled_quantity: number;
    returned_quantity: number;
}

export class OrderResponseDto {
    id: number;
    order_code: string;
    order_date: Date;
    status: string;
    customer: CustomerResponseDto;
    store_data: object;
    order_items: OrderItemResponseDto[];
    order_through: string;
    delivery_type: string;
    payment_status: string;
    payment_method: string;
    external_order_id: string;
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