# Connection Pool Behavior: Low Traffic / No Users

## Quick Answer

**No, the pool size does NOT remain at maximum when there are no users.**

The pool dynamically adjusts between **MIN** and **MAX** based on actual usage:
- **MIN connections**: Always maintained (even with zero users)
- **MAX connections**: Only created when needed
- **Idle connections**: Closed after `idleTimeoutMillis` (but never below MIN)

---

## How Connection Pools Work

### Pool Size Behavior

```
┌─────────────────────────────────────────┐
│         Connection Pool                 │
│                                         │
│  MIN = 5  ← Always maintained          │
│  MAX = 50 ← Only created when needed   │
│                                         │
│  Current Size: 5-50 (dynamic)         │
└─────────────────────────────────────────┘
```

### Example Scenarios

#### Scenario 1: No Users (Idle State)

```
Time: 00:00 - No traffic
Pool Size: 5 connections (MIN)
Status: All 5 connections idle, waiting
PostgreSQL Connections: 5
```

**What happens:**
- Pool maintains exactly **MIN** connections (5)
- These connections stay open for fast response
- No connections are closed (MIN is the floor)
- Very low resource usage

#### Scenario 2: Low Traffic (1-2 Users)

```
Time: 10:00 - 2 concurrent requests
Pool Size: 5-7 connections
Status: 2 active, 3-5 idle
PostgreSQL Connections: 5-7
```

**What happens:**
- Pool uses existing MIN connections first
- Creates new connections only if all MIN are busy
- After request completes, connection becomes idle
- Idle connections above MIN are closed after 30 seconds

#### Scenario 3: High Traffic (Peak Load)

```
Time: 14:00 - 50 concurrent requests
Pool Size: 50 connections (MAX)
Status: All 50 active
PostgreSQL Connections: 50
```

**What happens:**
- Pool grows to MAX (50 connections)
- All connections actively serving requests
- New requests wait if all connections are busy
- After traffic subsides, pool shrinks back to MIN

#### Scenario 4: Traffic Drops (After Peak)

```
Time: 15:00 - Traffic drops to zero
Pool Size: 50 → 5 (gradually)
Status: Connections closing after idle timeout
PostgreSQL Connections: 50 → 5
```

**What happens:**
- Active connections complete their requests
- Connections become idle
- After 30 seconds of idle time, connections above MIN are closed
- Pool shrinks to MIN (5 connections) within ~30 seconds

---

## Configuration Parameters Explained

### Your Current Settings

```typescript
// API Pool
DB_POOL_MAX = 50        // Maximum connections (peak capacity)
DB_POOL_MIN = 5         // Minimum connections (always maintained)
DB_IDLE_TIMEOUT_MS = 30000  // Close idle connections after 30 seconds

// Worker Pool
DB_WORKER_POOL_MAX = 30
DB_WORKER_POOL_MIN = 2
DB_WORKER_IDLE_TIMEOUT_MS = 30000
```

### How Each Parameter Works

| Parameter | Behavior | Example |
|-----------|----------|---------|
| **MIN** | Always maintained, never closed | Even with 0 users, 5 connections stay open |
| **MAX** | Maximum allowed, only created when needed | Only reaches 50 during high traffic |
| **idleTimeoutMillis** | Time before closing idle connections above MIN | Connections idle >30s are closed (but never below MIN) |

---

## Detailed Behavior Timeline

### Example: Application Starts → No Traffic → Traffic Arrives → Traffic Leaves

```
┌─────────────────────────────────────────────────────────────┐
│ Timeline: Connection Pool Size Over Time                    │
└─────────────────────────────────────────────────────────────┘

00:00 - Application starts
        Pool Size: 0 → 5 (creates MIN connections)
        Status: Ready, waiting for requests

00:05 - Still no users
        Pool Size: 5 (maintains MIN)
        Status: All idle, no connections closed

01:00 - First user arrives (1 request)
        Pool Size: 5 (uses existing connection)
        Status: 1 active, 4 idle

01:30 - Traffic spike (20 concurrent requests)
        Pool Size: 5 → 20 (creates more connections)
        Status: 20 active, 0 idle

02:00 - Peak traffic (50 concurrent requests)
        Pool Size: 20 → 50 (reaches MAX)
        Status: 50 active, 0 idle, new requests may wait

02:30 - Traffic drops (10 concurrent requests)
        Pool Size: 50 (all connections still open)
        Status: 10 active, 40 idle

03:00 - Traffic drops to zero
        Pool Size: 50 (connections become idle)
        Status: 0 active, 50 idle

03:30 - 30 seconds after last request (idleTimeoutMillis)
        Pool Size: 50 → 5 (closes 45 idle connections)
        Status: 0 active, 5 idle (MIN maintained)

04:00 - Still no traffic
        Pool Size: 5 (maintains MIN)
        Status: All idle, waiting for next request
```

---

## Resource Usage Comparison

### With No Users

```
Configuration: MAX=50, MIN=5, idleTimeout=30s

After 30 seconds of no traffic:
├── Pool Size: 5 connections (MIN)
├── PostgreSQL Connections: 5
├── Memory Usage: ~5MB (very low)
└── CPU Usage: Minimal (idle connections)
```

### With High Traffic

```
Configuration: MAX=50, MIN=5, idleTimeout=30s

During peak traffic:
├── Pool Size: 50 connections (MAX)
├── PostgreSQL Connections: 50
├── Memory Usage: ~50MB
└── CPU Usage: High (active queries)
```

**Key Point**: Pool automatically scales down when not needed, saving resources.

---

## Why MIN Connections Stay Open

### Benefits of Maintaining MIN Connections

1. **Fast Response Time**
   - No connection creation delay for first request
   - Immediate database access
   - Better user experience

2. **Low Overhead**
   - MIN connections use minimal resources when idle
   - PostgreSQL handles idle connections efficiently
   - Cost is negligible

3. **Predictable Performance**
   - Consistent response times
   - No cold start delays
   - Better for monitoring and SLA

### Trade-offs

| Aspect | MIN=5 | MIN=0 |
|--------|-------|-------|
| **First Request Speed** | Instant | ~50-100ms delay |
| **Idle Resource Usage** | 5 connections | 0 connections |
| **PostgreSQL Connections** | 5 always | 0 when idle |
| **Memory Usage** | ~5MB | 0MB |

**Recommendation**: Keep MIN at 2-5 for most applications. The resource cost is minimal, and the performance benefit is significant.

---

## Monitoring Pool Behavior

### Check Current Pool Size

```sql
-- Check active connections (approximate pool usage)
SELECT 
    count(*) as active_connections,
    count(*) FILTER (WHERE state = 'active') as active_queries,
    count(*) FILTER (WHERE state = 'idle') as idle_connections,
    count(*) FILTER (WHERE state = 'idle in transaction') as idle_in_transaction
FROM pg_stat_activity
WHERE datname = 'your_database_name';
```

### Monitor Pool Growth/Shrinkage

```sql
-- Track connection count over time
SELECT 
    now() as timestamp,
    count(*) as total_connections,
    count(*) FILTER (WHERE state = 'active') as active,
    count(*) FILTER (WHERE state = 'idle') as idle
FROM pg_stat_activity
WHERE datname = 'your_database_name';
```

### Application-Level Monitoring

Add logging to track pool behavior:

```typescript
// Example: Log pool statistics
setInterval(() => {
  const pool = dataSource.driver.pool;
  console.log({
    total: pool.totalCount,
    idle: pool.idleCount,
    waiting: pool.waitingCount,
  });
}, 60000); // Every minute
```

---

## Configuration Recommendations by Traffic Pattern

### Low Traffic Application (Mostly Idle)

```bash
DB_POOL_MAX=20
DB_POOL_MIN=2          # Lower MIN for low traffic
DB_IDLE_TIMEOUT_MS=30000
```

**Behavior**: Maintains 2 connections when idle, scales to 20 when needed.

### Medium Traffic Application (Steady Load)

```bash
DB_POOL_MAX=30
DB_POOL_MIN=5          # Standard MIN
DB_IDLE_TIMEOUT_MS=30000
```

**Behavior**: Maintains 5 connections when idle, scales to 30 when needed.

### High Traffic Application (Variable Load)

```bash
DB_POOL_MAX=50
DB_POOL_MIN=10         # Higher MIN for faster scaling
DB_IDLE_TIMEOUT_MS=30000
```

**Behavior**: Maintains 10 connections when idle, scales to 50 when needed.

### Very High Traffic (Always Busy)

```bash
DB_POOL_MAX=100
DB_POOL_MIN=20         # High MIN to handle baseline load
DB_IDLE_TIMEOUT_MS=60000  # Longer timeout (connections rarely idle)
```

**Behavior**: Maintains 20 connections, rarely drops below 30-40 even during low periods.

---

## Common Questions

### Q: Will pool size be 50 even with 0 users?

**A**: No. After 30 seconds of no traffic, pool shrinks to MIN (5 connections).

### Q: How long does it take to shrink from MAX to MIN?

**A**: Approximately `idleTimeoutMillis` (30 seconds by default). All idle connections above MIN are closed after this timeout.

### Q: What if traffic suddenly spikes after being idle?

**A**: Pool quickly creates new connections (up to MAX) to handle the spike. First request uses existing MIN connection (fast), subsequent requests may wait briefly while new connections are created.

### Q: Can I set MIN to 0 to save resources?

**A**: Yes, but first request will be slower (~50-100ms) due to connection creation overhead. Not recommended for production.

### Q: What happens if MAX is too low?

**A**: Requests will wait for available connections. You'll see connection timeout errors and slow response times during peak traffic.

### Q: What happens if MIN is too high?

**A**: Unnecessary resource usage when idle. PostgreSQL connections consume memory (~1MB each). Not critical, but wasteful.

---

## Best Practices

1. **Set MIN based on baseline load**
   - If you always have 5-10 concurrent users: MIN=5
   - If mostly idle: MIN=2
   - If always busy: MIN=10-20

2. **Set MAX based on peak load**
   - Calculate: Peak concurrent requests × 1.2 (20% buffer)
   - Example: 40 peak requests → MAX=50

3. **Monitor and adjust**
   - Track actual pool usage
   - Adjust MIN/MAX based on real traffic patterns
   - Don't over-provision

4. **Consider idleTimeoutMillis**
   - 30 seconds: Good default
   - Lower (10s): More aggressive cleanup, faster resource release
   - Higher (60s): Less connection churn, better for bursty traffic

---

## Summary

| Scenario | Pool Size | Behavior |
|----------|-----------|----------|
| **No users, idle** | MIN (5) | Maintains minimum, all idle |
| **Low traffic** | MIN to MIN+5 | Uses existing, creates if needed |
| **High traffic** | Up to MAX (50) | Grows to handle load |
| **Traffic drops** | MAX → MIN | Shrinks after idleTimeoutMillis |
| **Long idle period** | MIN (5) | Stays at minimum, ready for next request |

**Key Takeaway**: The pool is **dynamic** and **self-adjusting**. It maintains MIN connections for fast response, scales to MAX when needed, and automatically shrinks when idle. You don't need to manually adjust it based on user count.

