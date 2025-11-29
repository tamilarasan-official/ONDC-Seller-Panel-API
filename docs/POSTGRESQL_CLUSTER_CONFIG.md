# PostgreSQL Cluster Configuration Guide
## Multi-Database Shared Cluster Setup

When multiple databases share the same PostgreSQL cluster/instance, you need to configure `max_connections` to accommodate **all databases and applications** that connect to the cluster.

---

## Understanding the Shared Cluster

```
┌─────────────────────────────────────────┐
│     PostgreSQL Cluster/Instance         │
│     (Single max_connections limit)      │
├─────────────────────────────────────────┤
│  Database 1: ONDC-Seller-Panel-API     │
│  Database 2: Other Application 1        │
│  Database 3: Other Application 2        │
│  Database 4: Analytics DB                │
│  ...                                     │
└─────────────────────────────────────────┘
```

**Key Point**: All databases share the same `max_connections` limit in `postgresql.conf`.

---

## Step 1: Calculate Total Connections Needed

### Formula

```
Total max_connections = 
  (Sum of all application connections) + 
  (System/Admin connections) + 
  (Buffer for monitoring/tools)
```

### Connection Calculation Per Application

For each application/database, calculate:
```
Application Connections = 
  (API_POOL_MAX + WORKER_POOL_MAX) × Number_of_Instances
```

### Example Calculation

**Scenario**: 3 applications sharing the cluster

#### Application 1: ONDC-Seller-Panel-API (Production)
- API Pool: 50 connections
- Worker Pool: 30 connections
- Instances: 3
- **Total**: (50 + 30) × 3 = **240 connections**

#### Application 2: Buyer API (Production)
- API Pool: 40 connections
- Worker Pool: 20 connections
- Instances: 2
- **Total**: (40 + 20) × 2 = **120 connections**

#### Application 3: Analytics Service (Production)
- API Pool: 20 connections
- Worker Pool: 10 connections
- Instances: 1
- **Total**: (20 + 10) × 1 = **30 connections**

#### System Connections
- PostgreSQL superuser/admin: 5
- Monitoring tools (pgAdmin, Grafana, etc.): 10
- Backup tools: 5
- **Total**: **20 connections**

#### Buffer (20% safety margin)
- Buffer: (240 + 120 + 30 + 20) × 0.2 = **82 connections**

**Grand Total**: 240 + 120 + 30 + 20 + 82 = **492 connections**

**Recommended `max_connections`**: **500**

---

## Step 2: PostgreSQL Configuration (postgresql.conf)

### Production Cluster Configuration

```conf
# ============================================
# Connection Settings
# ============================================
max_connections = 500                    # Total for all databases
superuser_reserved_connections = 10     # Reserved for superuser

# ============================================
# Memory Settings (Shared across all DBs)
# ============================================
# Calculate based on total RAM available
# Example for 16GB RAM server:

shared_buffers = 4GB                     # 25% of RAM (up to 8GB)
effective_cache_size = 12GB             # 75% of RAM
work_mem = 16MB                          # Per operation (adjust based on concurrent queries)
maintenance_work_mem = 1GB               # For VACUUM, CREATE INDEX, etc.

# ============================================
# Connection Pooling (if using PgBouncer)
# ============================================
# If using connection pooler, you can reduce max_connections
# and use pooler to manage connections more efficiently

# ============================================
# Query Performance
# ============================================
random_page_cost = 1.1                   # For SSD storage
effective_io_concurrency = 200           # For SSD storage
max_parallel_workers_per_gather = 4      # Parallel query workers
max_parallel_workers = 8                 # Total parallel workers

# ============================================
# Write-Ahead Logging (WAL)
# ============================================
wal_buffers = 16MB
min_wal_size = 1GB
max_wal_size = 4GB
checkpoint_completion_target = 0.9

# ============================================
# Autovacuum (Important for multi-DB cluster)
# ============================================
autovacuum = on
autovacuum_max_workers = 6               # Increase for multiple databases
autovacuum_naptime = 10s                  # Check every 10 seconds
autovacuum_vacuum_threshold = 50
autovacuum_analyze_threshold = 50

# ============================================
# Logging
# ============================================
log_connections = on                     # Track connection attempts
log_disconnections = on                  # Track disconnections
log_duration = off                       # Can enable for debugging
log_line_prefix = '%t [%p]: [%l-1] user=%u,db=%d,app=%a,client=%h '
log_timezone = 'UTC'
```

---

## Step 3: Per-Database Connection Limits (Optional)

You can set connection limits per database to prevent one database from consuming all connections:

```sql
-- Connect as superuser
ALTER DATABASE ondc_seller_panel_db CONNECTION LIMIT 250;
ALTER DATABASE buyer_api_db CONNECTION LIMIT 130;
ALTER DATABASE analytics_db CONNECTION LIMIT 50;

-- Reserve some connections for other databases
-- Remaining: 500 - 250 - 130 - 50 = 70 connections for other DBs
```

**Note**: These limits are enforced per database, but total cannot exceed `max_connections`.

---

## Step 4: Memory Calculation for Shared Cluster

### Formula

```
Total Server RAM = X GB

shared_buffers = X × 0.25 (max 8GB)
effective_cache_size = X × 0.75
work_mem = (RAM - shared_buffers) / (max_connections × 2)
```

### Example: 16GB RAM Server

```conf
shared_buffers = 4GB              # 25% of 16GB
effective_cache_size = 12GB      # 75% of 16GB
work_mem = 16MB                   # (16GB - 4GB) / (500 × 2) ≈ 12MB, rounded to 16MB
```

### Example: 32GB RAM Server

```conf
shared_buffers = 8GB              # 25% of 32GB (capped at 8GB)
effective_cache_size = 24GB       # 75% of 32GB
work_mem = 24MB                   # (32GB - 8GB) / (500 × 2) ≈ 24MB
```

**Warning**: If `work_mem` is too high, complex queries can consume excessive memory. Monitor and adjust.

---

## Step 5: Monitoring Connections

### Check Current Connection Usage

```sql
-- Total connections by database
SELECT 
    datname,
    count(*) as connections,
    max_conn as max_allowed
FROM pg_stat_database 
JOIN pg_database ON pg_stat_database.datid = pg_database.oid
GROUP BY datname, max_conn
ORDER BY connections DESC;

-- Detailed connection information
SELECT 
    datname,
    usename,
    application_name,
    client_addr,
    state,
    count(*) as connections
FROM pg_stat_activity
WHERE datname IS NOT NULL
GROUP BY datname, usename, application_name, client_addr, state
ORDER BY connections DESC;

-- Total active connections
SELECT count(*) as total_connections 
FROM pg_stat_activity;

-- Connections by state
SELECT state, count(*) 
FROM pg_stat_activity 
GROUP BY state;
```

### Check Connection Limits

```sql
-- Check max_connections setting
SHOW max_connections;

-- Check per-database limits
SELECT datname, datconnlimit 
FROM pg_database 
WHERE datconnlimit != -1;  -- -1 means unlimited
```

### Monitor Connection Wait Events

```sql
-- Connections waiting for locks or resources
SELECT 
    datname,
    usename,
    application_name,
    wait_event_type,
    wait_event,
    state
FROM pg_stat_activity
WHERE wait_event_type IS NOT NULL
ORDER BY wait_event_type;
```

---

## Step 6: Recommended postgresql.conf Template

### For Production Cluster (16GB RAM, 500 connections)

```conf
# ============================================
# FILE LOCATIONS
# ============================================
data_directory = '/var/lib/postgresql/data'
hba_file = '/etc/postgresql/14/main/pg_hba.conf'
ident_file = '/etc/postgresql/14/main/pg_ident.conf'

# ============================================
# CONNECTIONS AND AUTHENTICATION
# ============================================
listen_addresses = '*'                    # Or specific IPs
port = 5432
max_connections = 500
superuser_reserved_connections = 10

# ============================================
# MEMORY SETTINGS
# ============================================
shared_buffers = 4GB
effective_cache_size = 12GB
work_mem = 16MB
maintenance_work_mem = 1GB
dynamic_shared_memory_type = posix

# ============================================
# QUERY TUNING
# ============================================
random_page_cost = 1.1
effective_io_concurrency = 200
max_parallel_workers_per_gather = 4
max_parallel_workers = 8
max_worker_processes = 8

# ============================================
# WRITE-AHEAD LOG
# ============================================
wal_buffers = 16MB
min_wal_size = 1GB
max_wal_size = 4GB
checkpoint_completion_target = 0.9
wal_compression = on

# ============================================
# REPLICATION (if using)
# ============================================
# max_wal_senders = 3
# wal_keep_segments = 32

# ============================================
# AUTOVACUUM
# ============================================
autovacuum = on
autovacuum_max_workers = 6
autovacuum_naptime = 10s
autovacuum_vacuum_threshold = 50
autovacuum_analyze_threshold = 50
autovacuum_vacuum_scale_factor = 0.2
autovacuum_analyze_scale_factor = 0.1

# ============================================
# CLIENT CONNECTION DEFAULTS
# ============================================
timezone = 'UTC'
lc_messages = 'en_US.UTF-8'
lc_monetary = 'en_US.UTF-8'
lc_numeric = 'en_US.UTF-8'
lc_time = 'en_US.UTF-8'
default_text_search_config = 'pg_catalog'

# ============================================
# LOGGING
# ============================================
logging_collector = on
log_directory = 'log'
log_filename = 'postgresql-%Y-%m-%d_%H%M%S.log'
log_rotation_age = 1d
log_rotation_size = 100MB
log_connections = on
log_disconnections = on
log_duration = off
log_line_prefix = '%t [%p]: [%l-1] user=%u,db=%d,app=%a,client=%h '
log_timezone = 'UTC'
log_min_duration_statement = 2000        # Log queries > 2 seconds
```

---

## Step 7: Connection Pooling with PgBouncer (Recommended)

For shared clusters, **PgBouncer** is highly recommended to:
- Reduce connection overhead
- Better connection management
- Allow higher `max_connections` in PgBouncer than PostgreSQL

### PgBouncer Configuration (pgbouncer.ini)

```ini
[databases]
ondc_seller_panel_db = host=localhost port=5432 dbname=ondc_seller_panel_db
buyer_api_db = host=localhost port=5432 dbname=buyer_api_db
analytics_db = host=localhost port=5432 dbname=analytics_db

[pgbouncer]
pool_mode = transaction              # Transaction-level pooling
max_client_conn = 1000               # Client connections to PgBouncer
default_pool_size = 25              # Connections per database pool
min_pool_size = 5
reserve_pool_size = 5
reserve_pool_timeout = 3
max_db_connections = 100             # Max connections per database
max_user_connections = 50
listen_addr = *
listen_port = 6432
auth_type = md5
auth_file = /etc/pgbouncer/userlist.txt
logfile = /var/log/pgbouncer/pgbouncer.log
pidfile = /var/run/pgbouncer/pgbouncer.pid
admin_users = postgres
stats_users = postgres
```

### Application Connection (via PgBouncer)

```bash
# Instead of connecting directly to PostgreSQL
POSTGRES_HOST=pgbouncer-server
POSTGRES_PORT=6432  # PgBouncer port, not 5432

# PostgreSQL max_connections can be lower
# PgBouncer manages the connection pool
```

**Benefits**:
- Applications connect to PgBouncer (port 6432)
- PgBouncer maintains smaller pool to PostgreSQL (port 5432)
- Can handle 1000+ client connections with only 100 PostgreSQL connections

---

## Step 8: Per-Environment Recommendations

### Development Cluster (All Dev Databases)

```conf
max_connections = 100
shared_buffers = 512MB
effective_cache_size = 2GB
work_mem = 4MB
```

### Demo/Staging Cluster (All Demo Databases)

```conf
max_connections = 200
shared_buffers = 1GB
effective_cache_size = 4GB
work_mem = 8MB
```

### Production Cluster (All Production Databases)

```conf
max_connections = 500              # Or higher based on calculation
shared_buffers = 4GB               # 25% of RAM
effective_cache_size = 12GB        # 75% of RAM
work_mem = 16MB                    # Adjust based on query complexity
```

---

## Step 9: Applying Configuration Changes

### 1. Edit postgresql.conf

```bash
sudo nano /etc/postgresql/14/main/postgresql.conf
# Or
sudo nano /var/lib/postgresql/data/postgresql.conf
```

### 2. Reload Configuration (for most settings)

```bash
# Connect as superuser
sudo -u postgres psql

# Reload configuration
SELECT pg_reload_conf();

# Or restart PostgreSQL service
sudo systemctl reload postgresql
# Or
sudo systemctl restart postgresql
```

### 3. Verify Changes

```sql
-- Check max_connections
SHOW max_connections;

-- Check other settings
SHOW shared_buffers;
SHOW effective_cache_size;
SHOW work_mem;
```

**Note**: Some settings (like `max_connections`, `shared_buffers`) require a **full restart**, not just a reload.

---

## Step 10: Monitoring and Alerts

### Create Monitoring Query

```sql
-- Connection usage percentage
SELECT 
    (SELECT count(*) FROM pg_stat_activity) as current_connections,
    current_setting('max_connections')::int as max_connections,
    round(
        (SELECT count(*) FROM pg_stat_activity)::numeric / 
        current_setting('max_connections')::numeric * 100, 
        2
    ) as usage_percentage;
```

### Set Up Alerts

Alert when connection usage exceeds:
- **Warning**: 70% of max_connections
- **Critical**: 85% of max_connections

### Connection by Database Dashboard Query

```sql
SELECT 
    datname,
    count(*) as connections,
    round(count(*)::numeric / current_setting('max_connections')::numeric * 100, 2) as pct_of_total
FROM pg_stat_activity
WHERE datname IS NOT NULL
GROUP BY datname
ORDER BY connections DESC;
```

---

## Troubleshooting

### Error: "remaining connection slots are reserved"

**Cause**: `max_connections` reached, reserved connections only available to superuser.

**Solution**:
1. Check current connections: `SELECT count(*) FROM pg_stat_activity;`
2. Identify which database is using most connections
3. Increase `max_connections` or reduce application pool sizes
4. Consider PgBouncer for better connection management

### One Database Consuming All Connections

**Solution**: Set per-database connection limits:
```sql
ALTER DATABASE problematic_db CONNECTION LIMIT 100;
```

### High Memory Usage

**Cause**: `work_mem` too high × many concurrent queries.

**Solution**: Reduce `work_mem` or limit concurrent complex queries.

---

## Best Practices for Shared Clusters

1. **Calculate First**: Always calculate total connections needed before setting `max_connections`
2. **Use PgBouncer**: Highly recommended for production shared clusters
3. **Set Per-DB Limits**: Prevent one database from consuming all connections
4. **Monitor Regularly**: Track connection usage by database
5. **Plan for Growth**: Leave 20-30% buffer for new applications
6. **Document**: Keep track of which applications use which databases
7. **Test Changes**: Test configuration changes in staging first

---

## Quick Reference: Configuration Checklist

- [ ] Calculate total connections needed (all applications)
- [ ] Set `max_connections` in postgresql.conf
- [ ] Configure memory settings based on total RAM
- [ ] Set per-database connection limits (optional)
- [ ] Configure autovacuum for multiple databases
- [ ] Set up connection monitoring
- [ ] Configure logging for connection tracking
- [ ] Consider PgBouncer for connection pooling
- [ ] Test configuration in staging
- [ ] Document all databases and their connection requirements
- [ ] Set up alerts for connection usage

---

## Example: Complete Setup for 3 Applications

### Applications Sharing Cluster:
1. ONDC-Seller-Panel-API: 240 connections (3 instances)
2. Buyer-API: 120 connections (2 instances)
3. Analytics-Service: 30 connections (1 instance)

### postgresql.conf Settings:

```conf
max_connections = 500
shared_buffers = 4GB
effective_cache_size = 12GB
work_mem = 16MB
autovacuum_max_workers = 6
```

### Per-Database Limits:

```sql
ALTER DATABASE ondc_seller_panel_db CONNECTION LIMIT 250;
ALTER DATABASE buyer_api_db CONNECTION LIMIT 130;
ALTER DATABASE analytics_db CONNECTION LIMIT 50;
-- Remaining: 70 for other databases
```

This ensures no single database can consume all connections while allowing all applications to operate normally.

