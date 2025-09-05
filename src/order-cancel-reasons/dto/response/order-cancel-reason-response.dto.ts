export class OrderCancelReasonResponseDto {
  id: number;
  code: string;
  reason: string;
  is_rto: boolean;
  is_part_cancel: boolean;
  cancelled_by?: string;
}
