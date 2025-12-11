# 🚀 Quick Implementation Guide

## Phase 1: Database Optimization (IMMEDIATE - Do Now)

### Step 1: Run the Migration

```bash
cd /home/sathish/Workspace/ONDC-Seller-Panel-API
npm run migration:run
```

**What it does**:
- Adds 3 optimized indexes to `store_webhook_outbox` table
- Fixes slow webhook worker queries (9.67s → <50ms)
- Expected impact: 99.5% query performance improvement

**Verification**:
```bash
# Connect to database
psql -U your_db_user -d your_database

# Check indexes were created
\d store_webhook_outbox

# Should see these indexes:
# - idx_store_webhook_outbox_status_scheduled
# - idx_store_webhook_outbox_scheduled_id  
# - idx_store_webhook_outbox_attempt_count
```

---

## Phase 2: Connection Pool Configuration (IMMEDIATE)

### Step 2: Update .env File

Add these configurations to your `.env` file:

```bash
# ============================================
# Database Connection Pool - REQUIRED
# ============================================
DB_POOL_MAX=50
DB_POOL_MIN=10
DB_CONNECTION_TIMEOUT_MS=10000
DB_IDLE_TIMEOUT_MS=30000

# ============================================
# Webhook Worker Configuration - OPTIONAL
# ============================================
STORE_WEBHOOK_BATCH_SIZE=20
STORE_WEBHOOK_CONCURRENT_BATCH=5
STORE_WEBHOOK_TIMEOUT_MS=5000
```

### Step 3: Restart Application

```bash
# Using PM2
pm2 restart ondc-staging-admin-api

# Or using systemctl
sudo systemctl restart ondc-staging-admin-api

# Or for development
npm run start:dev
```

---

## Phase 3: Test & Monitor

### Step 4: Test Multi-Store Creation

Create 3 stores and monitor:

**Expected Results After Fix**:
- ✅ No connection timeout errors
- ✅ Store creation completes in ~90-120 seconds (vs 140s before)
- ✅ Webhook worker queries complete in <50ms (vs 9.67s before)
- ✅ API remains responsive during creation

**Monitor Logs**:
```bash
# Watch application logs
pm2 logs ondc-staging-admin-api --lines 100

# Look for:
# - "Query time" logs (should be <100ms)
# - No "Connection terminated" errors
# - "Store creation COMPLETED" messages
```

### Step 5: Verify Database Performance

```sql
-- Check query performance
EXPLAIN ANALYZE
SELECT * FROM store_webhook_outbox 
WHERE (status = 'PENDING' AND (scheduled_at IS NULL OR scheduled_at <= NOW()))
   OR (status = 'FAILED' AND scheduled_at IS NOT NULL AND scheduled_at <= NOW())
ORDER BY scheduled_at ASC, id ASC 
LIMIT 20;

-- Should show:
-- Execution Time: <50ms (was 9670ms)
-- Using indexes: idx_store_webhook_outbox_*
```

---

## 🎯 Success Metrics

| Metric | Before | Target | How to Check |
|--------|--------|--------|--------------|
| Webhook Query Time | 9.67s | <50ms | Check slow query logs |
| Connection Timeouts | 5+ errors | 0 errors | Monitor application logs |
| Store Creation (3 stores) | 140s | 90-120s | Time the creation process |
| API Responsiveness | Poor | Normal | Try other API calls during creation |

---

## 🚨 Troubleshooting

### Issue 1: Migration Fails

**Error**: "relation store_webhook_outbox does not exist"

**Solution**: Table wasn't created yet. Check if migration `1763000000000-CreateStoreWebhookOutbox.ts` was run first.

```bash
# Check migration status
npm run migration:show

# Run all pending migrations
npm run migration:run
```

---

### Issue 2: Still Seeing Timeouts

**Possible Causes**:
1. Migration didn't run successfully
2. .env changes not loaded
3. Application not restarted
4. Database max_connections too low

**Solutions**:
```bash
# 1. Verify indexes exist
psql -c "\d store_webhook_outbox"

# 2. Check .env loaded
pm2 env 0 | grep DB_POOL

# 3. Hard restart
pm2 delete ondc-staging-admin-api
pm2 start ecosystem.config.js

# 4. Check PostgreSQL connections limit
psql -c "SHOW max_connections;"
# Should be at least 100
```

---

### Issue 3: Slow Queries Still Occurring

**Check**:
```sql
-- Verify indexes are being used
EXPLAIN SELECT * FROM store_webhook_outbox 
WHERE status = 'PENDING';

-- Should show:
-- Index Scan using idx_store_webhook_outbox_status_scheduled
```

**If not using indexes**:
```sql
-- Analyze table to update statistics
ANALYZE store_webhook_outbox;

-- Rebuild indexes
REINDEX TABLE store_webhook_outbox;
```

---

## 📊 Monitoring Commands

### Check Connection Pool Status

```bash
# In application logs, look for:
grep "DB POOL" logs/application.log
```

### Check Webhook Backlog

```sql
SELECT 
    status,
    COUNT(*) as count,
    MAX(attempt_count) as max_retries
FROM store_webhook_outbox 
GROUP BY status;
```

### Check Active Database Connections

```sql
SELECT 
    count(*),
    state,
    wait_event_type
FROM pg_stat_activity 
WHERE datname = 'your_database_name'
GROUP BY state, wait_event_type;
```

---

## ✅ Completion Checklist

After completing Phase 1 & 2:

- [ ] Migration executed successfully
- [ ] Indexes created in database
- [ ] .env updated with new config
- [ ] Application restarted
- [ ] Multi-store creation tested
- [ ] No connection timeout errors observed
- [ ] Webhook queries running fast (<50ms)
- [ ] Monitoring set up

---

## 📞 Need Help?

**Before reaching out**, collect:
1. Application logs (last 500 lines)
2. Database query logs
3. Error messages with timestamps
4. Results of verification SQL queries

**Contact**:
- Slack: #backend-support
- Email: backend-team@valarcommerce.com

---

## 🎉 Expected Improvements

After implementing Phase 1 & 2:

```
Performance Improvements:
✅ Webhook queries: 99.5% faster (9.67s → <50ms)
✅ Connection timeouts: 100% reduction (5+ → 0)
✅ Store creation: 15-30% faster (140s → 90-120s)
✅ API responsiveness: Maintained during operations

System Stability:
✅ No cascade failures
✅ Predictable performance
✅ Better resource utilization
✅ Improved error handling
```

---

**Quick Start**: Just run these 3 commands!

```bash
# 1. Run migration
npm run migration:run

# 2. Update .env (manually add the config above)

# 3. Restart
pm2 restart ondc-staging-admin-api
```

That's it! Your system should now handle multi-store creation without timeouts. 🚀

