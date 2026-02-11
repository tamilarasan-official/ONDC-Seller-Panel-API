export class RoleResponseDto {
  id: number;
  name: string;
  description: string;
  status: boolean;
  permissions: object;
  total_users?: number;
  active_users?: number;
  inactive_users?: number;
  pending_users?: number;
}
