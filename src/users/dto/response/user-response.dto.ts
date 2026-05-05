import { RoleResponseDto } from 'src/roles/dto/response/role-response.dto';
import { StoreBasicResponseDto } from 'src/stores/dto/response/store-response.dto';

export class UserResponseDto {
  id: number;
  name: string;
  email: string;
  phone_number: string;
  role: RoleResponseDto;
  stores?: StoreBasicResponseDto[] | null;
  status: string;
  last_login_at: Date | null;
  /** Present on GET auth/profile: drives FCM register-user-token vs register-store-token. */
  notification_scope?: 'user' | 'store';
}
