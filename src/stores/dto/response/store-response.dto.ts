import { CategoryViewResponseDto } from 'src/category/dto/response/category-response.dto';

export class StoreListResponseDto {
  id: number;
  name: string;
  logo: string;
  address1: string;
  address2: string;
  address3: string;
  city: string;
  phone_number: string;
  email: string;
  status: string;
  category: CategoryViewResponseDto;
  is_kyc_verified: boolean;
}

export class StoreBasicResponseDto {
  id: number;
  name: string;
}
