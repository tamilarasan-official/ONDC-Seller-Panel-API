export class AuditLogResponseDto {
  id: number;
  type: string;
  store_id: number;
  order_id: number;
  invoice_id: number;
  status: string;
  updated_by: number | null;
  created_at: Date;
  updated_at: Date;
}