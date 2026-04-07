export const NOTIFICATION_DELIVERY_QUEUE_NAME = 'notification-delivery';

/** BullMQ job name for order-related FCM pushes */
export const NOTIFICATION_DELIVERY_JOB_ORDER_PUSH = 'order-push';

/** Postgres outbox `type` — unique with `reference_id` */
export const NOTIFICATION_OUTBOX_TYPE_ORDER_PUSH = 'order_push';

export const NOTIFICATION_OUTBOX_TYPE_INVOICE_STORE_PUSH =
  'invoice_store_push';

/**
 * Single job can notify store devices, eligible staff users, or both.
 * `referenceId` + `outboxType` tie the job to `notification_delivery_outbox`.
 */
export type NotificationDeliveryJobData = {
  storeId: number;
  orderId: number;
  /** pending | billed | cancelled | delivered — matches NotificationsService */
  status: string;
  notifyStore: boolean;
  notifyEligibleUsers: boolean;
  referenceId: string;
  outboxType: string;
};
