/**
 * Notification delivery queue is **on by default** when Redis is available.
 * Set `NOTIFICATION_QUEUE_ENABLED=false` (or `0`, `no`, `off`) to send FCM
 * synchronously from the API (legacy behaviour).
 */
export function isNotificationQueueExplicitlyDisabled(
  raw: string | undefined | null,
): boolean {
  const v = String(raw ?? '')
    .trim()
    .toLowerCase();
  return v === 'false' || v === '0' || v === 'no' || v === 'off';
}

export function resolveNotificationQueueEnabled(
  raw: string | undefined | null,
): boolean {
  const v = String(raw ?? '').trim();
  if (v === '') return true;
  return !isNotificationQueueExplicitlyDisabled(v);
}
