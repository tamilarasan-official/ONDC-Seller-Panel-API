import { CategoryViewResponseDto } from 'src/category/dto/response/category-response.dto';

export class StoreListResponseDto {
  id: number;
  name: string;
  display_name: string;
  logo: string;
  address1: string;
  address2: string;
  address3: string;
  latitude: number;
  longitude: number;
  city: string;
  phone_number: string;
  email: string;
  status: string;
  status_description: string;
  category: CategoryViewResponseDto;
  is_kyc_verified: boolean;
  location_type: string;
  store_role: string;
  parent_store_id: number;
  food_type: string;
  buyer_app_visibility: boolean;
  review_count?: number;
  average_rating?: number | null;
}

export class StoreBasicResponseDto {
  id: number;
  name: string;
}
