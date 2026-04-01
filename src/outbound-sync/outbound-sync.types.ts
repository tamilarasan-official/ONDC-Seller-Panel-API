/**
 * Job payload for outbound HTTP calls; the worker resolves URL from target + path + env base URLs.
 */
export const OUTBOUND_JOB_TYPE_BUYER_SELLER_STATUS =
  'buyer.webhook.seller_status';

/** Path under buyer API: `{TAZTY_BUYER_API_BASE_URL}/api` + this. */
export const OUTBOUND_BUYER_PATH_SELLER_STATUS = '/buyer/webhook/seller-status';

/** Store open/close or timing webhooks under `/api`. */
export const OUTBOUND_JOB_TYPE_BUYER_STORE_WEBHOOK = 'buyer.webhook.store';

export const OUTBOUND_JOB_TYPE_BUYER_CATALOG_REFRESH = 'buyer.catalog.refresh';

/** Buyer cancel-reason CRUD at `{base}/cancel-reason` (no `/api` prefix). */
export const OUTBOUND_JOB_TYPE_BUYER_CANCEL_REASON = 'buyer.cancel_reason';

export const OUTBOUND_JOB_TYPE_DELIVERY_PARTNER_ORDER_STATUS =
  'delivery_partner.order.status';

/** POST create order at `{base}/partner/orders`. */
export const OUTBOUND_JOB_TYPE_DELIVERY_PARTNER_ORDER_CREATE =
  'delivery_partner.order.create';

/** POST review event to `{base}/partner/reviews`. */
export const OUTBOUND_JOB_TYPE_DELIVERY_PARTNER_REVIEW =
  'delivery_partner.review';

/** Path under delivery partner base: `{TAZTY_DELIVERY_PARTNER_API_BASE_URL}` + this. */
export function outboundDeliveryPartnerOrderStatusPath(orderId: string): string {
  return `/partner/orders/${orderId}/status`;
}

export const OUTBOUND_DELIVERY_PARTNER_PATH_ORDERS = '/partner/orders';

export const OUTBOUND_DELIVERY_PARTNER_PATH_REVIEWS = '/partner/reviews';

export type OutboundSyncJobTarget = 'buyer' | 'delivery_partner';

export type OutboundHttpMethod = 'POST' | 'PATCH' | 'DELETE';

export interface OutboundSyncJobData {
  type: string;
  referenceId: string;
  target: OutboundSyncJobTarget;
  /** Appended after buyer `/api` (default) or buyer base (see buyerSkipApiPrefix), or after delivery-partner base. */
  path: string;
  /** JSON body; may be an array for store webhooks. Omitted for DELETE when empty. */
  payload?: Record<string, unknown> | unknown[];
  headers?: Record<string, string>;
  /** Default POST. */
  method?: OutboundHttpMethod;
  /**
   * When true, Buyer URL is `{TAZTY_BUYER_API_BASE_URL}{path}` (no `/api` segment).
   * Used for `/ondc-search/*`, `/cancel-reason*`, etc.
   */
  buyerSkipApiPrefix?: boolean;

  /**
   * After successful POST for {@link OUTBOUND_JOB_TYPE_DELIVERY_PARTNER_ORDER_CREATE},
   * worker persists `delivery_reference_id` / codes on the invoice (same as sync `pushtoDeliveryPartner`).
   */
  invoiceFollowUp?: {
    invoiceId: number;
    pickupCode: string;
    deliveryCode: string;
  };
}
