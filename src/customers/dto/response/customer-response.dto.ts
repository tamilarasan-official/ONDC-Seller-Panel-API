export class CustomerResponseDto {
  id: number;
  name: string;
  email: string | null;
  phone: string;
  billing_address: CustomerBillingAddressResponseDto[];
}

export class CustomerBillingAddressResponseDto {
  id: number;
  address1: string;
  address2: string;
  address3: string;
  city: string;
  state: string;
  pincode: string;
  gps: string;
}

export class CustomerShippingAddressResponseDto {
  id: number;
  address1: string;
  address2: string;
  address3: string;
  city: string;
  state: string;
  pincode: string;
  gps: string;
}

/** Used for paginated list response (customers grouped by phone with merged addresses). */
export class CustomerListItemDto {
  id: number;
  name: string;
  email: string | null;
  phone: string;
  order_count: number;
  billing_address: CustomerBillingAddressResponseDto[];
  shipping_address: CustomerShippingAddressResponseDto[];
}
