/**
 * Outbound sync is **on by default** (queue + Redis when the module loads it).
 * Set `OUTBOUND_SYNC_ENABLED=false` (or `0`, `no`, `off`) to disable and run
 * without Redis (e.g. local dev); buyer webhook then uses sync `fetch` only.
 */
export function isOutboundSyncExplicitlyDisabled(raw: string | undefined | null): boolean {
  const v = String(raw ?? '')
    .trim()
    .toLowerCase();
  return v === 'false' || v === '0' || v === 'no' || v === 'off';
}

/** Empty/unset → enabled. Only explicit disable values turn it off. */
export function resolveOutboundSyncEnabled(raw: string | undefined | null): boolean {
  const v = String(raw ?? '').trim();
  if (v === '') return true;
  return !isOutboundSyncExplicitlyDisabled(v);
}
