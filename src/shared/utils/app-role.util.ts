/**
 * Single process layout for `APP_ROLE`:
 * - `api` — HTTP only; enqueues outbound jobs; Nest crons run (settlement, store webhooks, state poll).
 * - `worker` — no HTTP; consumes BullMQ outbound-sync queue only.
 * - `all` | `both` | `full` — HTTP + outbound consumer + same Nest crons (dev / single-node / small prod).
 *
 * Unknown values fall back to `api` (HTTP on, outbound consumer off) to avoid accidental duplicate consumers.
 */
export function normalizeAppRole(raw?: string | null): string {
  const v = String(raw ?? 'api').trim().toLowerCase();
  return v || 'api';
}

/** True only for dedicated worker pods (no HTTP listen). */
export function isAppRoleWorkerOnly(role: string): boolean {
  return normalizeAppRole(role) === 'worker';
}

/**
 * Roles that start BullMQ consumers: `OutboundSyncWorkerService` and
 * `NotificationDeliveryWorkerService` (outbound HTTP + FCM notification delivery).
 * `api` does not consume; scale consumers separately or use `all`/`both`/`full`.
 */
export function appRoleRunsOutboundConsumer(role: string): boolean {
  const r = normalizeAppRole(role);
  return (
    r === 'worker' ||
    r === 'both' ||
    r === 'all' ||
    r === 'full'
  );
}

export function describeAppRole(role: string): string {
  const r = normalizeAppRole(role);
  if (r === 'worker') {
    return 'worker-only (outbound BullMQ consumer, no HTTP)';
  }
  if (r === 'both' || r === 'all' || r === 'full') {
    return 'combined (HTTP + outbound BullMQ consumer + Nest crons)';
  }
  if (r === 'api') {
    return 'api (HTTP + Nest crons; outbound producer only)';
  }
  return `unlisted role "${r}" (outbound consumer off; same as api for BullMQ)`;
}
