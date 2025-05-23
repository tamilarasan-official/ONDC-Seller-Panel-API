import { RoleResponseDto } from "src/roles/dto/response/role-response.dto";
import { StoreBasicResponseDto } from "src/stores/dto/response/store-response.dto";

export class UserResponseDto {
    name: string;
    email: string;
    phone_number: string;
    role: RoleResponseDto;
    stores?: StoreBasicResponseDto[] | null;
}