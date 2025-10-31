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
