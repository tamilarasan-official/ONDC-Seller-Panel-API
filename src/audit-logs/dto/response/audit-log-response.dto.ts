export class AuditLogResponseDto {
  id: number;
  type: string;
  store_id: number;
  order_id: number;
  invoice_id: number;
  status: string;
  created_at: Date;
  updated_at: Date;
}