# Outbound sync — operations runbook

Queue + Postgres outbox for buyer webhooks (order seller-status, **store status/timing**), **buyer catalog refresh**, **buyer cancel-reason sync**, and delivery-partner **order create** (`/partner/orders`), **order status** (`/partner/orders/:id/status`), and **review.updated** (`/partner/reviews`). **Does not** replace Shiprocket, Mappls, or `postToLogistics` unless separately wired.

When outbound sync is **enabled**, store webhooks use this queue first; if enqueue fails, they fall back to `store_webhook_outbox` + the cron worker. When sync is **disabled**, store webhooks use only `store_webhook_outbox` (unchanged).

## Prerequisites

1. **Migration** — `outbound_sync_queue` applied (`npm run migration:run`).
2. **Redis** — reachable from API and worker (`REDIS_HOST`, `REDIS_PORT`, `REDIS_PASSWORD` if needed).
3. **Env (targets)**  
   - Buyer worker POSTs: `TAZTY_BUYER_API_BASE_URL`  
   - Delivery partner worker POSTs: `TAZTY_DELIVERY_PARTNER_API_BASE_URL` + `TAZTY_DELIVERY_PARTNER_API_KEY` (key is read **in the worker** from env, not stored in the outbox payload).

## Opt out (no Redis)

Set `OUTBOUND_SYNC_ENABLED=false` (or `0` / `no` / `off`). The API skips BullMQ; buyer and delivery-partner pushes use **synchronous HTTP** only.

## Process layout (`APP_ROLE`)

| Role | `APP_ROLE` | HTTP server | Outbound BullMQ consumer | Nest crons (settlements, store webhooks, state) |
|------|------------|-------------|--------------------------|--------------------------------------------------|
| API only | `api` (default) | Yes | No (enqueue only) | Yes |
| Worker only | `worker` | No (`init()` only) | Yes | Yes (same process — prefer dedicated worker pods without HTTP for scale) |
| **All-in-one** | `all`, `both`, or `full` | Yes | Yes | Yes |

Use **`APP_ROLE=all`** (or `both` / `full`) for **local dev, staging, or a single production node** when you want one process to serve HTTP, drain the outbound queue, and run schedulers.

For **scaled production**, keep **`api`** on many replicas and **`worker`** on one or more replicas that do **not** listen on HTTP, so you do not run duplicate BullMQ consumers or duplicate crons on every API pod.

Unknown `APP_ROLE` values are treated like **`api`** (HTTP on, outbound consumer off).

Run **at least one process with an outbound consumer** when outbound sync is enabled, or jobs will pile up in Redis.

## Monitoring

- **HTTP:** `GET /health/outbound-sync`  
  - `app_role` — current process role  
  - `snapshot.outbox_counts_by_status` — rows in `outbound_sync_queue` by `status` (watch **`failed`**)  
  - `snapshot.bullmq_job_counts` — BullMQ depths (`waiting`, `active`, `failed`, …) when the queue is connected  
  - `snapshot.queue_ready` — `false` if sync is disabled or Redis queue is not initialized  

Poll from your monitor or load balancer; alert on sustained **`failed`** outbox counts or large **`waiting`** / **`failed`** BullMQ counts.

## Failure modes

| Symptom | Likely cause |
|---------|----------------|
| API boot fails on Redis | Sync enabled but no Redis; set `OUTBOUND_SYNC_ENABLED=false` locally or provision Redis |
| Jobs never complete | No worker, or worker missing env URLs/keys |
| `failed` outbox grows | Downstream buyer/partner API errors; check worker logs and partner status |
| 202 “queued” but partner not updated | Worker not running or wrong `TAZTY_DELIVERY_PARTNER_*` on **worker** pods |
| **503** “Failed to queue …” from invoice status APIs | Enqueue failed (Redis/DB); **no sync HTTP fallback** — fix Redis/outbox; callers may retry |

## Logs

Worker logs include job id, type, target URL (without secrets), and HTTP errors. If enqueue fails, the API **logs an error** and returns **503** (same pattern as Buyer API seller-sync: no direct fallback POST).
