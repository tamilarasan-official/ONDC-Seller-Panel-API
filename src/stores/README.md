# Stores Module

This module handles store management, configuration, and operational state management.

## Temporary Close Override

### Overview

The Temporary Close Override feature allows store admins to temporarily close their store, overriding the normal business hours schedule. This takes immediate effect on the buyer side while maintaining standard business hours logic.

### Architecture

The feature is implemented using a **projection pattern** with PostgreSQL as the single source of truth:

- **`store_status_override`**: Stores temporary override settings (ONLINE/OFFLINE state, TTL, expiration)
- **`store_operational_state`**: Projection table containing computed effective status (OPEN/TEMP_CLOSED/CLOSED_BY_SCHEDULE)
- **`store_outbox_events`**: Transactional outbox for publishing state change events to RabbitMQ

### Status Precedence

The effective status follows this precedence:

1. **TEMP_CLOSED**: If `override.state = OFFLINE` and override is not expired
2. **OPEN**: Else if schedule is open (based on timing, available days, holidays)
3. **CLOSED_BY_SCHEDULE**: Else (schedule is closed)

**Important**: The system never forces a store open outside of schedule. An ONLINE override will not open a store if its schedule says it's closed.

### API Endpoints

#### PUT `/api/v1/stores/:storeId/override`

Set a temporary close override for a store.

**Request Body:**
```json
{
  "state": "OFFLINE",  // Required: "ONLINE" or "OFFLINE"
  "ttl_seconds": 7200,  // Optional: 300-43200 (5 minutes to 12 hours), default: 7200
  "reason_code": "MAINTENANCE",  // Optional: Reason code
  "note": "Temporary maintenance"  // Optional: Max 200 characters
}
```

**Response:**
```json
{
  "success": true,
  "message": "Override set successfully",
  "statusCode": 200,
  "data": {
    "effective_status": "TEMP_CLOSED",
    "expires_at": "2024-01-01T14:00:00Z"
  }
}
```

**Features:**
- Debounce: Same actor toggling same state within 5 seconds returns cached result
- Auto-expiration: Override expires after `ttl_seconds`
- Immediate effect: Buyer search filters out TEMP_CLOSED stores

#### DELETE `/api/v1/stores/:storeId/override`

Clear the temporary override for a store.

**Response:** 204 No Content

#### GET `/api/v1/stores/:storeId/state`

Get the current effective state of a store.

**Response:**
```json
{
  "success": true,
  "message": "Store state retrieved successfully",
  "statusCode": 200,
  "data": {
    "effective_status": "OPEN",
    "next_change_at": "2024-01-01T18:00:00Z"
  }
}
```

### Background Workers

#### Store State Scheduler Worker

- **Interval**: Configurable via `STORE_STATE_POLL_INTERVAL_MS` (default: 60000ms = 1 minute)
- **Function**: Periodically polls `store_operational_state` for stores where `next_change_at <= now()`
- **Action**: Recomputes effective status and updates projection
- **On Startup**: Cleans up stale states automatically

#### Outbox Relay Service

- **Function**: Relays unprocessed outbox events to RabbitMQ
- **Batch Size**: 500 events per run
- **Exchange**: `store.events` (configurable via `RABBITMQ_EXCHANGE_STORE_EVENTS`)
- **Routing Key**: Event type (e.g., `store.state.changed`)
- **Transaction Safety**: Events are marked as processed only after successful RabbitMQ publish

### Database Schema

#### `store_status_override`
- `store_id` (PK, integer, references `store.id`)
- `state` (text, check: 'ONLINE'|'OFFLINE')
- `reason_code` (text, nullable)
- `note` (text, nullable, max 200)
- `ttl_seconds` (integer, default: 7200)
- `expires_at` (timestamptz, not null)
- `actor_user_id` (integer, nullable, references `user.id`)
- `created_at`, `updated_at` (timestamptz)

#### `store_operational_state`
- `store_id` (PK, integer, references `store.id`)
- `effective_status` (text, check: 'OPEN'|'TEMP_CLOSED'|'CLOSED_BY_SCHEDULE')
- `next_change_at` (timestamptz, nullable)
- `computed_at` (timestamptz)

#### `store_outbox_events`
- `id` (PK, uuid)
- `store_id` (integer, references `store.id`)
- `type` (text, not null)
- `payload` (jsonb, not null)
- `created_at` (timestamptz)
- `processed_at` (timestamptz, nullable)

### Timezone

All time calculations use **Asia/Kolkata (IST, UTC+5:30)** timezone for schedule checks.

### Environment Variables

```bash
# Scheduler poll interval (milliseconds)
STORE_STATE_POLL_INTERVAL_MS=60000

# RabbitMQ exchange name for store events
RABBITMQ_EXCHANGE_STORE_EVENTS=store.events
```

### Integration with Buyer API

#### Search Endpoint

When querying stores, join `store_operational_state` and filter:
```sql
WHERE store_operational_state.effective_status = 'OPEN'
```

#### Store Page Endpoint

Display appropriate banners based on `effective_status`:

- **TEMP_CLOSED**: Show "Temporarily closed" banner with `next_change_at` as "reopens at" time
- **CLOSED_BY_SCHEDULE**: Show "Closed" with `next_change_at` as "opens at" time
- **OPEN**: Normal display

### Event Publishing

When store state changes, an event is published to RabbitMQ:

**Exchange**: `store.events`  
**Routing Key**: `store.state.changed`  
**Payload**:
```json
{
  "store_id": 123,
  "from": "OPEN",
  "to": "TEMP_CLOSED",
  "reason_code": "MAINTENANCE",
  "expires_at": "2024-01-01T14:00:00Z",
  "occurred_at": "2024-01-01T12:00:00Z"
}
```

### Testing

#### Unit Tests
- `computeEffectiveStatus.spec.ts`: Tests status precedence logic
- `calcNextChangeAt.spec.ts`: Tests next change time calculation

#### E2E Tests
- `store-state.e2e-spec.ts`: Tests API endpoints and state transitions

Run tests:
```bash
npm test -- stores/__tests__
```

### Migrations

Three migrations were added:

1. **1762000000004-CreateStoreStatusOverride.ts**: Creates `store_status_override` table
2. **1762000000005-CreateStoreOperationalState.ts**: Creates `store_operational_state` table
3. **1762000000006-CreateStoreOutboxEvents.ts**: Creates `store_outbox_events` table

Run migrations:
```bash
npm run migration:run
```

### Code Organization

All code is kept within the `stores` module:

```
src/stores/
├── entities/
│   ├── store-status-override.entity.ts
│   ├── store-operational-state.entity.ts
│   └── store-outbox-event.entity.ts
├── constants/
│   └── store-state.constants.ts
├── dto/
│   └── put-override.dto.ts
├── store-state.service.ts
├── store-state.controller.ts
├── publishers/
│   └── store-events.publisher.ts
├── outbox/
│   └── store-outbox.service.ts
├── schedulers/
│   └── store-state-scheduler.worker.ts
└── __tests__/
    ├── computeEffectiveStatus.spec.ts
    └── store-state.e2e-spec.ts
```

### Notes

- **No Redis**: The implementation uses in-memory debounce cache (should be replaced with Redis in production for multi-instance deployments)
- **Transaction Safety**: All state changes are wrapped in database transactions
- **Idempotency**: Upserts ensure idempotent operations
- **Exactly-Once Publishing**: Outbox pattern ensures events are published exactly once via relay service

