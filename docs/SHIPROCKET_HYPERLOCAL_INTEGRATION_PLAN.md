# Shiprocket Hyperlocal External API – Integration Plan

Based on the **Shiprocket Hyperlocal External API Technical Document**, this plan outlines how to integrate Shiprocket Hyperlocal with the ONDC Seller Panel API for last-mile delivery.

---

## 1. API Overview (from document)

| Capability | Endpoint | Method | Purpose |
|------------|----------|--------|---------|
| **Authentication** | `https://apiv2.shiprocket.in/v1/external/auth/login` | POST | Get Bearer token (valid 10 days). Create external user in Shiprocket panel first. |
| **Serviceability** | `/v1/external/courier/serviceability` | GET | Check if hyperlocal delivery is possible; get courier list and rates. **Geo (lat/long) mandatory.** |
| **Add Pickup** | `/v1/external/settings/company/addpickup` | POST | Register store/warehouse as pickup location (lat, long, `is_hyperlocal: 1`). |
| **Create Order** | (from Postman / doc – create order with pickup_id, delivery address, weight, etc.) | POST | Create shipment in Shiprocket; returns `order_id` / `shipment_id`. |
| **Assign AWB** | `/v1/external/courier/assign/awb` | POST | Assign courier to shipment (`shipment_id`, optional `future_pickup_scheduled`, `vehicle_type`). |
| **Cancel Order** | `/v1/external/orders/cancel` | POST | Cancel by `ids` (order IDs) or `awb_codes`, optional `reason`. |
| **Webhooks** | Your callback URL | POST | Shiprocket sends tracking updates (status, rider_data, pickup_otp, drop_otp). Use `x-api-key` for verification. |

**Constraints**

- Token valid **10 days**; must refresh via login again.
- **Hyperlocal**: `is_new_hyperlocal=1` and lat/long required for pickup and delivery.
- Webhook URL must not contain: shiprocket, kartrocket, sr, localhost, kr.
- Return **200** from webhook handler.

**Organization restriction**

- Shiprocket integration is enabled **only for organization code: valar**. For other orgs, hyperlocal stores use the existing logistics flow (e.g. GoSwift). The API endpoints `GET /shiprocket/serviceability` and `POST /shiprocket/pickup` require the `org-code: valar` header; `createShipment` uses Shiprocket only when the store’s `organization_code` is valar (case-insensitive).

---

## 2. Current State (ONDC Seller Panel)

- **Invoices**: `createShipment` uses `postToLogistics()` → **GoSwift** (`goswift/shipments`). Invoice has `delivery_reference_id`, `pickup_code`, `delivery_code`, `agent_details`.
- **Orders**: Delivery partner status webhook at `/orders/webhook/delivery-partner/status` (and rider/location); expects `delivery_reference_id`, status, `agent_details`, etc.
- **Stores**: Have address (address1, city, state, pincode); may need **lat/long** for Shiprocket (store or store address).
- **Config**: `LOGISTICS_BASE_URL` used for current logistics; no Shiprocket-specific env yet.

---

## 3. Integration Strategy

**Option A – Shiprocket as additional provider**  
Keep GoSwift; add Shiprocket as a second logistics provider (e.g. per store or per order type).  
**Option B – Replace GoSwift for hyperlocal**  
Use Shiprocket Hyperlocal for eligible orders (e.g. by pincode/zone) and keep existing flow for others.

Recommended: **Option A** (configurable per store or delivery type) so existing flows stay intact.

---

## 4. Module Detail Plan

### 4.1 New module: `ShiprocketModule`

**Path:** `src/shiprocket/shiprocket.module.ts`

| Component | Type | Responsibility |
|-----------|------|----------------|
| **ShiprocketModule** | Module | Registers Shiprocket services and controller; exports services for use by InvoicesModule / OrdersModule. |
| **ShiprocketAuthService** | Service | Login (`POST .../auth/login`), cache token in memory with TTL (e.g. 9 days), expose `getToken()`, refresh on 401. |
| **ShiprocketApiService** | Service | HTTP client: base URL from config, inject Bearer token, `get()/post()`, map Shiprocket errors to Nest exceptions. |
| **ShiprocketService** | Service | Orchestrates API calls: `checkServiceability()`, `addPickup()`, `createOrder()`, `assignAwb()`, `cancelOrder()`. Uses Auth + Api internally. |
| **ShiprocketController** | Controller | Internal/admin or partner-facing: e.g. `GET /shiprocket/serviceability`, `POST /shiprocket/pickup` (add pickup for store). Optional: health/token check. |

**Exports:** `ShiprocketService` (and optionally `ShiprocketAuthService` if another module needs token).

**Config:** Read `SHIPROCKET_BASE_URL`, `SHIPROCKET_EMAIL`, `SHIPROCKET_PASSWORD`, `SHIPROCKET_WEBHOOK_SECRET`, `SHIPROCKET_TOKEN_TTL_SECONDS` via `ConfigService` (no new config module required if using global ConfigModule).

**Suggested directory layout:**

```
src/shiprocket/
├── shiprocket.module.ts
├── shiprocket.controller.ts      # serviceability, add-pickup (if exposed)
├── shiprocket.service.ts         # orchestration: serviceability, createOrder, assignAwb, cancel
├── shiprocket-auth.service.ts    # token login + cache
├── shiprocket-api.service.ts     # HTTP client with auth header
├── dto/
│   ├── serviceability-query.dto.ts
│   ├── add-pickup.dto.ts
│   ├── create-order.dto.ts
│   └── webhook-payload.dto.ts
└── interfaces/
    └── shiprocket-api.interface.ts  # response types
```

**No new entities** in this module; persistence of Shiprocket IDs stays in existing entities (invoice, store config).

---

### 4.2 Existing modules to extend

| Module | Changes |
|--------|--------|
| **StoresModule** | Add optional `lat`, `long` on store address (or store) entity; add optional `shiprocket_pickup_id`, `shiprocket_pickup_code`, `use_shiprocket_hyperlocal` on store config (or new entity `store_shiprocket_pickup`). When “enable Shiprocket” is saved, call `ShiprocketService.addPickup()` and store returned IDs. Import **ShiprocketModule**. |
| **InvoicesModule** | Import **ShiprocketModule**. In **InvoicesService**: inside `createShipment()` (or a dedicated method), if store is configured for Shiprocket Hyperlocal, call `ShiprocketService.createOrder()` + `assignAwb()` instead of `postToLogistics('goswift/shipments', ...)`. Persist Shiprocket `order_id`/`shipment_id` in `invoice.delivery_reference_id` (or dedicated column). For cancel flow, call `ShiprocketService.cancelOrder()` when invoice/order is cancelled. |
| **OrdersModule** | Add **webhook endpoint** for Shiprocket: e.g. `POST /orders/webhook/delivery-tracking` (URL must not contain shiprocket, kartrocket, sr, localhost, kr). Verify `x-api-key` header against `SHIPROCKET_WEBHOOK_SECRET`. Parse body (shipment_id, order_id, current_status, rider_data, etc.), map status to existing delivery-partner status, find invoice by `delivery_reference_id` (or `shiprocket_order_id`), update invoice/order and `agent_details`. Return 200. Optionally reuse existing delivery-partner status handler logic. Import **ShiprocketModule** only if you need `ShiprocketService` for status mapping; else just add controller + use ConfigService for secret. |

---

### 4.3 App module

- Add **ShiprocketModule** to `imports` in `app.module.ts`.

---

### 4.4 Dependency flow

```
AppModule
  └── ShiprocketModule          (new)
        ├── ShiprocketAuthService
        ├── ShiprocketApiService
        ├── ShiprocketService
        └── ShiprocketController
  └── StoresModule
        └── imports: [ ..., ShiprocketModule ]   → use ShiprocketService for addPickup
  └── InvoicesModule
        └── imports: [ ..., ShiprocketModule ]   → use ShiprocketService for createOrder, assignAwb, cancel
  └── OrdersModule
        └── (optional) imports: [ ShiprocketModule ]  → if status mapping lives in ShiprocketService
        └── OrdersController: new route POST /orders/webhook/delivery-tracking (Shiprocket webhook)
```

---

### 4.5 Phase–module mapping

| Phase | Primary module | Components |
|-------|----------------|------------|
| 1 – Config & auth | ShiprocketModule | ShiprocketAuthService, ShiprocketApiService, env vars |
| 2 – Serviceability & pickup | ShiprocketModule + StoresModule | ShiprocketService.serviceability, addPickup; Store (lat/long), store config (pickup IDs) |
| 3 – Create order & assign | ShiprocketModule + InvoicesModule | ShiprocketService.createOrder, assignAwb; InvoicesService.createShipment branching |
| 4 – Webhook | OrdersModule (optional ShiprocketModule) | New webhook route, x-api-key, status map, update invoice/order |
| 5 – Cancel | InvoicesModule (or OrdersModule) | ShiprocketService.cancelOrder from cancel flow |
| 6 – Feature flag / routing | InvoicesModule + StoresModule | Store config “use_shiprocket_hyperlocal”, branch in createShipment |

---

## 5. Phased Implementation Plan

### Phase 1: Configuration and auth

**1.1 Environment and config**

- Add env vars, e.g.:
  - `SHIPROCKET_BASE_URL=https://apiv2.shiprocket.in/v1/external`
  - `SHIPROCKET_EMAIL`, `SHIPROCKET_PASSWORD` (external API user)
  - `SHIPROCKET_WEBHOOK_SECRET` (x-api-key for webhook verification)
- Add a config module or extend existing config to expose these (no secrets in code).

**1.2 Token management**

- Create a small **ShiprocketAuthService** (or equivalent):
  - Call `POST .../auth/login` with email/password.
  - Cache token in memory (or Redis) with expiry (e.g. 9 days to be safe).
  - Expose `getToken()` that returns cached token or refreshes.
- Use this token in all outbound Shiprocket API calls as `Authorization: Bearer <token>`.

**1.3 HTTP client**

- Create a **ShiprocketApiService** (or client) that:
  - Uses `SHIPROCKET_BASE_URL`.
  - Injects auth token on every request.
  - Handles 401 (re-login and retry once if desired).
  - Centralizes logging and error mapping for Shiprocket responses.

**Deliverables:** Config, auth service, API client; unit tests for auth and client.

---

### Phase 2: Serviceability and pickup

**2.1 Serviceability**

- **Endpoint (internal or used by frontend):** e.g. `GET /delivery/shiprocket/serviceability` (or under invoices/orders).
- **Input:** Pickup postcode, delivery postcode, `lat_from`, `long_from`, `lat_to`, `long_to` (and optionally `mode_of_transport`).
- **Implementation:**
  - Call Shiprocket `GET /courier/serviceability?delivery_postcode=...&pickup_postcode=...&is_new_hyperlocal=1&lat_from=...&long_from=...&lat_to=...&long_to=...`.
  - Return list of couriers with `courier_name`, `rates`, `distance` (and any IDs if needed later).
- **Data:** Pickup = store address; delivery = order shipping address. Ensure store and shipping address have **lat/long** (add columns or use a geocoding step).

**2.2 Store address lat/long**

- Add `lat`, `long` to store address (or store) if not present; backfill via geocoding if needed.
- Use these in serviceability and add-pickup.

**2.3 Add pickup (store as pickup location)**

- When a store is enabled for Shiprocket Hyperlocal (e.g. flag or config):
  - Call Shiprocket `POST /settings/company/addpickup` with store name, address, phone, email, pin_code, lat, long, `is_hyperlocal: 1`.
  - Store returned `pickup_id` and `pickup_code` (e.g. in `store` or `store_config` or a new `store_shiprocket_pickup` table).
- Idempotency: if `pickup_code` already stored for that store, skip or update as per business rule.

**Deliverables:** Serviceability API, store lat/long support, add-pickup on store config; integration tests with Shiprocket sandbox if available.

---

### Phase 2 (simplified) – Use Shiprocket when store is hyperlocal

**Decision rule (no separate flag):** If a store has **hyperlocal delivery**, use Shiprocket for that store. No separate “use_shiprocket_hyperlocal” config.

- **Source of truth:** `store.config.delivery_type === 1` (Hyper Local). See `config/constants.ts`: `DELIVERY_TYPES`: `{ id: 1, name: 'Hyper Local', key: 'hyperlocal' }`.
- **Skip:** Separate “enable Shiprocket” toggle or “use_shiprocket_hyperlocal” flag; infer from existing `delivery_type`.
- **Register pickup:** Do **not** add a dedicated Phase 2 “wire add pickup when store is enabled”. Instead, in **Phase 3** (createShipment): when the store is hyperlocal (`delivery_type === 1`), ensure pickup exists — if there is no row in `store_shiprocket_pickup` for this store, call `ShiprocketService.addPickup()` with store address (and lat/long from `store.address`), save result to `StoreShiprocketPickup`, then call createOrder/assignAwb. So pickup registration is **lazy on first shipment** for that hyperlocal store.
- **Store address:** Store address already has `latitude` and `longitude`; required for addPickup and serviceability.

---

### Phase 3: Create order and assign AWB

**3.0 When to use Shiprocket (routing)**

- Use Shiprocket only when **store is hyperlocal**: `store.config.delivery_type === 1` (Hyper Local). For all other stores, keep existing logistics (e.g. GoSwift).
- **Ensure pickup before create order:** For a hyperlocal store, if there is no `StoreShiprocketPickup` row for that store, call `ShiprocketService.addPickup()` with store name, address, phone, email, pincode, lat/long from `store.address`, then save `pickup_id`, `pickup_code`, `company_id` into `StoreShiprocketPickup`. Then proceed to create order. (Lazy registration on first shipment.)

**3.1 Create order (create shipment in Shiprocket)**

- Rely on Shiprocket Postman/API doc for exact **Create Order** payload (order_id, pickup_id, delivery address, weight, dimensions, payment type, etc.).
- **Trigger:** After invoice is generated and dimensions are known (reuse or mirror existing `createShipment` flow). **Only when store is hyperlocal** (see 3.0).
- **Mapping:**
  - Pickup: use stored `pickup_id` / `pickup_code` from `StoreShiprocketPickup` for the store (or from addPickup just called).
  - Delivery: order shipping address + lat/long.
  - Weight/dimensions: from existing invoice/shipment DTO or default.
  - Order reference: e.g. `invoice.id` or `order.id` so webhooks can be matched.
- **Response:** Persist Shiprocket `order_id` and/or `shipment_id` on **invoice** (e.g. `delivery_reference_id` or a dedicated `shiprocket_order_id` / `shiprocket_shipment_id`).
- **Errors:** Map Shiprocket errors to 4xx/5xx and user-friendly messages; handle “not serviceable” (e.g. fallback to other provider or show message).

**3.2 Assign AWB**

- After create order returns successfully:
  - Call `POST /courier/assign/awb` with `shipment_id` (and optionally `future_pickup_scheduled`, `vehicle_type`).
  - Do **not** send `courier_id` for hyperlocal (per doc).
- On success, store AWB if returned (e.g. in invoice or a tracking table) for tracking and cancel flows.
- Handle doc-specified errors: 422 (missing shipment_id), 400 (no courier serviceable), 500 (invalid status / “Try Assigning Courier via Shiprocket Quick”), 350 (wallet recharge), 403 (unauthorized), 404 (shipment not found).

**Deliverables:** Create-order integration, AWB assignment, persistence of Shiprocket IDs and AWB; error handling and logging.

---

### Phase 4: Webhook (tracking updates)

**4.1 Webhook endpoint**

- **URL:** e.g. `POST /orders/webhook/shiprocket` (or under a shared delivery-partner path). Must not contain restricted keywords (shiprocket, kartrocket, sr, localhost, kr) – use a neutral path like `/delivery/webhook/tracking`.
- **Verification:** Read `x-api-key` header; compare with `SHIPROCKET_WEBHOOK_SECRET`; reject with 401 if missing or invalid.
- **Payload:** Parse JSON (e.g. `awb`, `order_id`, `shipment_id`, `current_status`, `current_status_id`, `shipment_status`, `rider_data`, `pickup_otp`, `drop_otp`, `etd`, `delivered_date`, etc.).

**4.2 Status mapping**

- Map Shiprocket statuses to your existing delivery partner statuses (e.g. RIDER ASSIGNED → rider_assigned, PICKED UP → picked_up, OUT FOR DELIVERY → out_for_delivery, DELIVERED → delivered, CANCELLED → cancelled, RTO statuses if needed).
- Reuse or extend existing **delivery partner status webhook** logic that updates invoice/order and `agent_details` (rider name, phone, etc.) so that:
  - Existing order/invoice and rider/location webhooks continue to work.
  - Shiprocket webhook updates the same (or linked) invoice/order using `order_id` or `shipment_id` ↔ `delivery_reference_id`.

**4.3 Idempotency and response**

- Process payload (update DB, emit events if any); return **200 OK** quickly so Shiprocket does not retry unnecessarily.
- Use idempotency (e.g. by `shipment_id` + `current_status_id` + timestamp) to avoid duplicate updates.

**Deliverables:** Webhook route, auth, status mapping, persistence, idempotency; tests with sample payloads from doc.

---

### Phase 5: Cancel order

**5.1 Cancel in Shiprocket**

- When an order/invoice is cancelled on your side (e.g. order cancelled or return flow):
  - If `shiprocket_order_id` (or equivalent) exists, call `POST /orders/cancel` with `ids: [ shiprocket_order_id ]` and optional `reason`.
- Handle 200 and non-200 responses; update local state (e.g. invoice status) accordingly.

**5.2 AWB-based cancel**

- If you only have AWB stored, use `awb_codes` in the cancel request (as per doc).

**Deliverables:** Cancel integration from order/invoice cancellation flow; error handling and logging.

---

### Phase 6: Feature flag and routing

**6.1 When to use Shiprocket**

- **Rule:** Use Shiprocket when **store has hyperlocal delivery** (`store.config.delivery_type === 1`). No separate feature flag.
- In `createShipment` (or equivalent), branch:
  - If `store.config.delivery_type === 1`: ensure pickup (lazy addPickup if needed), then use Shiprocket create order + assign AWB and store Shiprocket IDs.
  - Else: keep existing GoSwift flow and existing webhook.

**6.2 Delivery charge calculation**

- Option 1: Use Shiprocket serviceability **rates** when showing delivery fee to customer (before order).
- Option 2: Keep current logic and use Shiprocket only for fulfilment; align with product/design.

**Deliverables:** Feature flag or config, routing logic in shipment creation, minimal changes to existing invoice/order APIs.

---

## 6. Data Model Changes (suggested)

| Location | Change |
|----------|--------|
| **Store / Store address** | Add `lat`, `long` (if not present). |
| **Store config** | Add optional `shiprocket_pickup_id`, `shiprocket_pickup_code`, `use_shiprocket_hyperlocal` (or in a separate table). |
| **Invoice** | Already has `delivery_reference_id`, `pickup_code`, `delivery_code`, `agent_details`. Add optional `shiprocket_order_id`, `shiprocket_shipment_id`, `shiprocket_awb` if you want to keep Shiprocket-specific IDs separate. |
| **Order / Shipping address** | Ensure `lat`, `long` available for delivery (add or geocode). |

---

## 7. Environment Variables Checklist

```env
# Shiprocket Hyperlocal
SHIPROCKET_BASE_URL=https://apiv2.shiprocket.in/v1/external
SHIPROCKET_EMAIL=<external_user_email>
SHIPROCKET_PASSWORD=<external_user_password>
SHIPROCKET_WEBHOOK_SECRET=<x-api-key for webhook>
# Optional: token cache TTL (seconds), e.g. 777600 for 9 days
SHIPROCKET_TOKEN_TTL_SECONDS=777600
```

---

## 8. Testing and Rollout

- **Unit:** Auth (token refresh), API client (mock responses), status mapping, webhook parsing.
- **Integration:** Use Shiprocket sandbox/staging if provided; else minimal production calls with test store and test orders.
- **Webhook:** Use ngrok or similar to receive webhooks locally; replay sample payloads from doc.
- **Rollout:** Enable per store or per region; monitor `delivery_reference_id` and webhook success rate; fallback to existing logistics on failure.

---

## 9. Document References

- **Shiprocket Hyperlocal External API Technical Document** (provided .docx).
- **Postman collection:** https://apidocs.shiprocket.in/#2fe757ce-e268-4b28-8763-d6dbb8640e45
- **External user setup:** https://app.shiprocket.in/seller/settings/additional-settings/api-users

---

## 10. Anything missed?

| Item | Note |
|------|------|
| **Hyperlocal = delivery_type 1** | Already in codebase: `config/constants.ts` `DELIVERY_TYPES`: `{ id: 1, name: 'Hyper Local', key: 'hyperlocal' }`. Store config has `delivery_type`; use `store.config.delivery_type === 1` to decide Shiprocket. |
| **Store address lat/long** | Already present: `StoreAddress` has `latitude`, `longitude`. Required for addPickup and serviceability. |
| **Customer/delivery address lat/long** | Required for Create Order (delivery lat/long). Customer shipping address has GPS fields (see migration `AddGpsToCustomerAddresses`). Ensure they are set when order is hyperlocal. |
| **Order-level delivery type** | Orders have `delivery_type`; typically it aligns with store config. Using `store.config.delivery_type === 1` is sufficient for “use Shiprocket for this store”. If you ever need per-order override, check `order.delivery_type` as well. |
| **Create Order payload** | Exact request body for Shiprocket Create Order must be taken from Shiprocket Postman/API doc when implementing Phase 3. |
| **Webhook URL** | Must not contain: shiprocket, kartrocket, sr, localhost, kr. Use a neutral path (e.g. `/orders/webhook/delivery-tracking`). |

---

## 11. Summary Checklist

| Phase | Items |
|-------|--------|
| 1 | Config, env vars, ShiprocketAuthService, ShiprocketApiService, token caching |
| 2 | Serviceability API, store lat/long (already present), add-pickup; **simplified:** use Shiprocket when store is hyperlocal (`delivery_type === 1`), no separate flag; pickup registration is lazy in Phase 3. |
| 3 | Ensure pickup for hyperlocal store (lazy addPickup if no StoreShiprocketPickup); create order (shipment) mapping, persist Shiprocket IDs, assign AWB, error handling |
| 4 | Webhook endpoint, x-api-key verification, status mapping, update invoice/order and agent_details |
| 5 | Cancel order integration from cancellation flow |
| 6 | Routing = use Shiprocket when `store.config.delivery_type === 1`; optional delivery charge from serviceability |

This plan keeps your existing GoSwift and delivery-partner webhook behaviour intact. Shiprocket is used only for stores with **hyperlocal delivery** (`delivery_type === 1`); no separate “enable Shiprocket” flag. Pickup is registered lazily when the first shipment is created for a hyperlocal store.
