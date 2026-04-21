/**
 * Response and request types for Shiprocket External (Hyperlocal) API.
 * Ref: Shiprocket Hyperlocal External API Technical Document
 */

export interface ShiprocketAuthResponse {
  company_id: number;
  created_at: string;
  email: string;
  first_name: string;
  id: number;
  last_name: string;
  token: string;
}

export interface ShiprocketServiceabilityCourier {
  courier_name: string;
  rates: number;
  distance?: number;
}

export interface ShiprocketServiceabilityResponse {
  status: boolean;
  data: ShiprocketServiceabilityCourier[];
}

export interface ShiprocketAddPickupResponse {
  success: boolean;
  company_name?: string;
  full_name?: string;
  pickup_id: number;
  address: {
    id: number;
    company_id: number;
    pickup_code: string;
    address: string;
    city: string;
    state: string;
    country: string;
    pin_code: string;
    phone: string;
    email: string;
    name: string;
    lat?: string;
    long?: string;
    [key: string]: unknown;
  };
}

/** Single line item for Shiprocket create order */
export interface ShiprocketOrderItem {
  name: string;
  category_name: string;
  sku: string;
  units: number;
  selling_price: string;
  hsn?: number;
}

/** Create order (adhoc) request - hyperlocal: pickup_id, delivery address with lat/long */
export interface ShiprocketCreateOrderPayload {
  order_id: string; // our reference e.g. order code
  order_date: string; // YYYY-MM-DD HH:MM
  pickup_location: string; // pickup location code
  billing_customer_name?: string;
  billing_last_name?: string;
  billing_address: string;
  billing_city: string;
  billing_state?: string;
  billing_country: string;
  billing_pincode?: string;
  billing_phone: string;
  billing_email?: string;
  latitude?: number;
  longitude?: number;
  shipping_is_billing?: boolean;
  order_items?: ShiprocketOrderItem[];
  payment_method: 'Prepaid' | 'COD';
  sub_total:number;
  length:number;
  breadth:number;
  height:number;
  weight:number;
  shipping_method:string;
}

export interface ShiprocketCreateOrderResponse {
  order_id: number; // Shiprocket order ID
  channel_order_id: string;
  shipment_id: number;
  status: string;
  status_code: number;
  onboarding_completed_now?:number;
  awb_code?:string;
  courier_company_id?:string;
  courier_name?:string;
  new_channel?:boolean;
  packaging_box_error?:string;
  on_delivery_attempt?: number;
  [key: string]: unknown;
}

export interface ShiprocketAssignAwbResponse {
  success: boolean;
  message?: string;
}

export interface ShiprocketCancelOrderResponse {
  status_code: number;
  message: string;
}

export interface ShiprocketErrorResponse {
  status_code?: number;
  message?: string;
  status?: string;
  errors?: Record<string, string[]>;
}
