export class NotificationResponseDto {
  id: number;
  title: string;
  body: string;
  type: string;
  icon: string;
  click_action: string;
  is_read: boolean;
  data: any;
  created_at: Date;
  read_at?: Date;
}

export class StoreNotificationListResponseDto {
  notifications: NotificationResponseDto[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export class SendNotificationResponseDto {
  stores_notified: number;
  users_sent: number;
  users_failed: number;
  total_tokens: number;
}

export class UnreadCountResponseDto {
  count: number;
}
