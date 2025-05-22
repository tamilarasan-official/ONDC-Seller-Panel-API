import { RoleResponseDto } from "src/roles/dto/response/role-response.dto";

export class UserResponseDto {
    name: string;
    email: string;
    phone_number: string;
    role: RoleResponseDto;
}