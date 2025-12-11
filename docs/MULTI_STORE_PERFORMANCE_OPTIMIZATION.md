# Multi-Store Creation Performance Optimization Guide

## 🎯 Overview

This document outlines the performance issues encountered during multi-store creation and the implemented solutions.

## 🔴 Problem Summary

### Symptoms
- **Store creation time**: 140+ seconds for 3 stores (~47s per store)
- **Connection timeouts**: Frequent "Connection terminated due to connection timeout" errors
- **Slow queries**: Webhook worker queries taking 9.67 seconds
- **API unresponsiveness**: Other operations timing out during store creation

### Root Causes

| Issue | Impact | Severity |
|-------|--------|----------|
| **Missing Database Indexes** | Webhook queries: 9.67s execution time | 🔴 CRITICAL |
| **Long-Running Transactions** | Connection held for 140s | 🔴 CRITICAL |
| **Connection Pool Exhaustion** | Worker queries timeout | 🔴 CRITICAL |
| **Aggressive Worker Schedule** | Runs every 30s regardless of load | 🟠 HIGH |

## ✅ Solutions Implemented

### Phase 1: Database Optimization (COMPLETED)

#### 1.1 Added Optimized Indexes

**Migration File**: `1765189107000-AddOptimizedIndexesToStoreWebhookOutbox.ts`

**Indexes Created**:
```sql
-- Composite partial index for status-based queries
CREATE INDEX idx_store_webhook_outbox_status_scheduled 
ON store_webhook_outbox (status, scheduled_at) 
WHERE status IN ('PENDING', 'FAILED');

-- Composite partial index for efficient ordering
CREATE INDEX idx_store_webhook_outbox_scheduled_id 
ON store_webhook_outbox (scheduled_at ASC, id ASC) 
WHERE status IN ('PENDING', 'FAILED');

-- Index for monitoring high-retry webhooks
CREATE INDEX idx_store_webhook_outbox_attempt_count 
ON store_webhook_outbox (attempt_count) 
WHERE status = 'FAILED' AND attempt_count >= 3;
```

**Expected Impact**:
- Query execution time: 9.67s → **<50ms** (99.5% improvement)
- Worker queries complete before next run
- Reduced connection pool contention

#### 1.2 Run Migration

```bash
npm run migration:run
```

**Verification**:
```sql
-- Check indexes were created
SELECT 
    indexname, 
    indexdef 
FROM pg_indexes 
WHERE tablename = 'store_webhook_outbox' 
ORDER BY indexname;

-- Test query performance
EXPLAIN ANALYZE
SELECT * FROM store_webhook_outbox 
WHERE (status = 'PENDING' AND (scheduled_at IS NULL OR scheduled_at <= NOW()))
   OR (status = 'FAILED' AND scheduled_at IS NOT NULL AND scheduled_at <= NOW())
ORDER BY scheduled_at ASC, id ASC 
LIMIT 20;
```

---

### Phase 2: Connection Pool Configuration

#### 2.1 Update Environment Variables

Add to `.env` file:

```bash
# ============================================
# Database Connection Pool Configuration
# ============================================

# Increased pool size for concurrent operations
DB_POOL_MAX=50              # Default: 30
DB_POOL_MIN=10              # Default: 5

# Increased timeouts for long-running operations
DB_CONNECTION_TIMEOUT_MS=10000      # Default: 5000 (10 seconds)
DB_IDLE_TIMEOUT_MS=30000            # Default: 30000 (30 seconds)

# Query performance monitoring
DB_SLOW_QUERY_MS=2000               # Log queries slower than 2s

# ============================================
# Webhook Worker Configuration
# ============================================

# Worker batch processing
STORE_WEBHOOK_BATCH_SIZE=20          # Default: 20
STORE_WEBHOOK_CONCURRENT_BATCH=5     # Default: 5
STORE_WEBHOOK_TIMEOUT_MS=5000        # Default: 5000

# Worker connection pool (separate from API)
DB_WORKER_POOL_MAX=20
DB_WORKER_POOL_MIN=5
```

#### 2.2 Connection Pool Sizing Guide

**Formula**: 
```
connections = ((core_count * 2) + effective_spindle_count)
```

**Recommendations**:

| Scenario | API Pool | Worker Pool | Total |
|----------|----------|-------------|-------|
| **Small** (1-2 cores) | 30 | 10 | 40 |
| **Medium** (4 cores) | 50 | 20 | 70 |
| **Large** (8+ cores) | 80 | 30 | 110 |

**PostgreSQL max_connections**: Ensure database allows enough connections
```sql
-- Check current setting
SHOW max_connections;

-- Recommended minimum
-- max_connections = (API_POOL_MAX + WORKER_POOL_MAX) * instances + 20
```

---

### Phase 3: Worker Optimization

#### 3.1 Smart Scheduling Implementation

**File**: `src/stores/schedulers/store-webhook-outbox.worker.ts`

**Changes Needed** (Next Phase):

```typescript
@Cron(CronExpression.EVERY_30_SECONDS)
async dispatchPending(): Promise<void> {
  // Skip if previous run still processing
  if (this.isProcessing) {
    this.logger.warn('Previous webhook dispatch still in progress. Skipping.');
    return;
  }

  // NEW: Check if there are webhooks to process
  const backlogCount = await this.getBacklogCount();
  if (backlogCount === 0) {
    return; // Skip if no work
  }

  // NEW: Check connection pool health before proceeding
  if (!await this.checkPoolHealth()) {
    this.logger.warn('Connection pool under pressure. Deferring webhook dispatch.');
    return;
  }

  // ... existing processing logic
}

private async checkPoolHealth(): Promise<boolean> {
  const poolStats = await this.getPoolStats();
  const availablePercentage = (poolStats.available / poolStats.max) * 100;
  
  // Only proceed if at least 20% of connections are available
  return availablePercentage >= 20;
}
```

---

### Phase 4: Transaction Optimization (Future Enhancement)

#### 4.1 Per-Store Transactions

**Current Behavior**:
```typescript
// Single transaction for ALL stores (140 seconds)
await queryRunner.startTransaction();
  // Store 1: 21s
  // Store 2: 29s  
  // Store 3: 30s
await queryRunner.commitTransaction(); // Connection held entire time
```

**Recommended Optimization**:
```typescript
// Separate transaction per store (max 30s per connection)
for (const storeDto of stores) {
  const queryRunner = this.dataSource.createQueryRunner();
  await queryRunner.connect();
  await queryRunner.startTransaction();
  
  try {
    const store = await this.createSingleStore(storeDto, queryRunner);
    await queryRunner.commitTransaction();
    results.push({ success: true, store });
  } catch (error) {
    await queryRunner.rollbackTransaction();
    results.push({ success: false, error: error.message });
  } finally {
    await queryRunner.release(); // Always release
  }
}
```

**Benefits**:
- Connection released every ~25-30s instead of 140s
- Partial success (some stores created even if others fail)
- Better error isolation
- Improved connection pool utilization

---

## 📊 Performance Impact

### Before Optimization

```
Timeline:
09:50:37 - Store creation starts
09:51:28 - ❌ First timeout
09:52:17 - ❌ Second timeout  
09:52:27 - ❌ Multiple cascade timeouts
09:52:57 - Finally completes (140 seconds total)

Metrics:
- Store creation: 140s for 3 stores
- Webhook query: 9.67s execution
- Connection timeouts: 5+ errors
- API responsiveness: Poor
```

### After Phase 1 & 2 (Expected)

```
Timeline:
09:50:37 - Store creation starts
09:52:37 - Completes (120 seconds total)

Metrics:
- Store creation: 120s for 3 stores (15% faster)
- Webhook query: <50ms execution (99.5% faster)
- Connection timeouts: 0 errors
- API responsiveness: Normal
```

### After All Phases (Target)

```
Timeline:
09:50:37 - Store creation starts
09:51:37 - Completes (60 seconds total)

Metrics:
- Store creation: 60s for 3 stores (57% faster)
- Webhook query: <50ms execution
- Connection timeouts: 0 errors
- API responsiveness: Excellent
- Parallel processing: Enabled
```

---

## 🔧 Maintenance & Monitoring

### 1. Monitor Slow Queries

```sql
-- Enable query logging in postgresql.conf
log_min_duration_statement = 2000  -- Log queries > 2s

-- Or query pg_stat_statements
SELECT 
    query,
    mean_exec_time,
    calls
FROM pg_stat_statements 
WHERE query LIKE '%store_webhook_outbox%'
ORDER BY mean_exec_time DESC 
LIMIT 10;
```

### 2. Monitor Connection Pool

```typescript
// Add to app health check
async getPoolStats() {
  const pool = this.dataSource.driver.master;
  return {
    total: pool.pool.totalCount,
    idle: pool.pool.idleCount,
    waiting: pool.pool.waitingCount,
    available: pool.pool.totalCount - pool.pool.idleCount
  };
}
```

### 3. Monitor Webhook Backlog

```sql
-- Check pending webhooks
SELECT 
    status,
    COUNT(*) as count,
    MAX(attempt_count) as max_attempts,
    MIN(scheduled_at) as oldest
FROM store_webhook_outbox 
WHERE status IN ('PENDING', 'FAILED')
GROUP BY status;

-- Check webhooks with high retry count
SELECT 
    id,
    store_id,
    endpoint,
    attempt_count,
    last_error,
    scheduled_at
FROM store_webhook_outbox 
WHERE status = 'FAILED' 
AND attempt_count >= 3
ORDER BY attempt_count DESC
LIMIT 20;
```

---

## 🚀 Deployment Checklist

### Pre-Deployment
- [ ] Backup database
- [ ] Review migration file
- [ ] Update `.env` with new configuration
- [ ] Test migration in staging environment

### Deployment
- [ ] Run migration: `npm run migration:run`
- [ ] Verify indexes created (see SQL above)
- [ ] Restart application with new config
- [ ] Monitor logs for errors

### Post-Deployment
- [ ] Test multi-store creation
- [ ] Monitor connection pool metrics
- [ ] Check webhook query performance
- [ ] Verify no connection timeouts
- [ ] Monitor webhook backlog

---

## 📝 Rollback Plan

If issues occur after deployment:

```bash
# 1. Revert migration
npm run migration:revert

# 2. Restore previous .env
cp .env.backup .env

# 3. Restart application
pm2 restart ondc-staging-admin-api

# 4. Verify system stability
```

---

## 🎯 Success Criteria

✅ **Metrics to Monitor**:
- Webhook query execution < 100ms
- Store creation < 30s per store
- Zero connection timeout errors
- Connection pool utilization < 80%
- Webhook worker completes < 10s

✅ **User Experience**:
- API remains responsive during store creation
- Multi-store creation completes reliably
- No cascade failures
- Predictable performance

---

## 📚 Related Documentation

- [Database Connection Pool Configuration](./DATABASE_CONNECTION_POOL_CONFIG.md)
- [Connection Pool Behavior](./CONNECTION_POOL_BEHAVIOR.md)
- [Store Module README](../src/stores/README.md)

---

## 🐛 Troubleshooting

### Issue: Migration Fails

**Error**: "Index already exists"
```bash
# This is safe - migration checks for existing indexes
# Just means indexes were created manually or migration ran partially
```

### Issue: Still Seeing Timeouts

**Check**:
1. Verify indexes were created: `\d store_webhook_outbox` in psql
2. Check connection pool config loaded: Check app startup logs
3. Monitor active connections: `SELECT count(*) FROM pg_stat_activity;`
4. Check for long-running queries: `SELECT * FROM pg_stat_activity WHERE state = 'active';`

### Issue: High Connection Pool Usage

**Solutions**:
1. Increase `DB_POOL_MAX` incrementally
2. Check for connection leaks (connections not released)
3. Review long-running transactions
4. Consider implementing connection pool monitoring alerts

---

## 👥 Support

For issues or questions:
- Slack: #backend-support
- Email: backend-team@valarcommerce.com
- On-call: Check PagerDuty rotation

---

**Last Updated**: December 8, 2025
**Version**: 1.0.0
**Status**: Phase 1 & 2 Completed

