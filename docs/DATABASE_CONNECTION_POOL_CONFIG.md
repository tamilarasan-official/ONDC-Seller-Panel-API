# Database Connection Pool Configuration Guide

This document provides recommended database connection pool settings for different environments.

## Overview

The application uses **two separate connection pools**:
1. **API Pool** (default connection) - For user-facing API requests
2. **Worker Pool** (named 'worker' connection) - For background scheduled workers

This separation prevents background workers from exhausting connections needed for API requests.

---

## Environment Configurations

### 🛠️ Development Environment

**Use Case**: Local development, testing, debugging
**Characteristics**: Low concurrent users, frequent restarts, debugging enabled

```bash
# ============================================
# API Connection Pool (Default)
# ============================================
DB_POOL_MAX=15
DB_POOL_MIN=2
DB_IDLE_TIMEOUT_MS=30000
DB_CONNECTION_TIMEOUT_MS=5000

# ============================================
# Worker Connection Pool
# ============================================
DB_WORKER_POOL_MAX=10
DB_WORKER_POOL_MIN=1
DB_WORKER_IDLE_TIMEOUT_MS=30000
DB_WORKER_CONNECTION_TIMEOUT_MS=5000

# ============================================
# Query Performance
# ============================================
DB_SLOW_QUERY_MS=5000

# ============================================
# PostgreSQL Server Settings (Recommended)
# ============================================
# max_connections = 100
# shared_buffers = 256MB
# effective_cache_size = 1GB
```

**Total Connections**: ~25 (15 API + 10 Worker)
**PostgreSQL max_connections**: Minimum 100 recommended

---

### 🎭 Demo/Staging Environment

**Use Case**: Pre-production testing, client demos, staging
**Characteristics**: Medium traffic, multiple testers, production-like load

```bash
# ============================================
# API Connection Pool (Default)
# ============================================
DB_POOL_MAX=30
DB_POOL_MIN=5
DB_IDLE_TIMEOUT_MS=30000
DB_CONNECTION_TIMEOUT_MS=5000

# ============================================
# Worker Connection Pool
# ============================================
DB_WORKER_POOL_MAX=20
DB_WORKER_POOL_MIN=3
DB_WORKER_IDLE_TIMEOUT_MS=30000
DB_WORKER_CONNECTION_TIMEOUT_MS=5000

# ============================================
# Query Performance
# ============================================
DB_SLOW_QUERY_MS=3000

# ============================================
# PostgreSQL Server Settings (Recommended)
# ============================================
# max_connections = 200
# shared_buffers = 512MB
# effective_cache_size = 2GB
```

**Total Connections**: ~50 (30 API + 20 Worker)
**PostgreSQL max_connections**: Minimum 200 recommended

---

### 🚀 Production Environment

**Use Case**: Live production system, high traffic
**Characteristics**: High concurrent users, critical performance, reliability

```bash
# ============================================
# API Connection Pool (Default)
# ============================================
DB_POOL_MAX=50
DB_POOL_MIN=10
DB_IDLE_TIMEOUT_MS=30000
DB_CONNECTION_TIMEOUT_MS=5000

# ============================================
# Worker Connection Pool
# ============================================
DB_WORKER_POOL_MAX=30
DB_WORKER_POOL_MIN=5
DB_WORKER_IDLE_TIMEOUT_MS=30000
DB_WORKER_CONNECTION_TIMEOUT_MS=5000

# ============================================
# Query Performance
# ============================================
DB_SLOW_QUERY_MS=2000

# ============================================
# PostgreSQL Server Settings (Recommended)
# ============================================
# max_connections = 300-500 (depending on server capacity)
# shared_buffers = 25% of RAM (up to 8GB)
# effective_cache_size = 50-75% of RAM
# work_mem = 16MB-64MB
# maintenance_work_mem = 1GB-2GB
```

**Total Connections**: ~80 (50 API + 30 Worker)
**PostgreSQL max_connections**: Minimum 300 recommended (500+ for high-traffic)

**Note**: If running multiple application instances, multiply connections per instance:
- 2 instances: ~160 total connections needed
- 3 instances: ~240 total connections needed

---

## Configuration Parameters Explained

### API Pool Parameters

| Parameter | Description | Dev | Demo | Prod |
|-----------|-------------|-----|------|------|
| `DB_POOL_MAX` | Maximum connections in API pool | 15 | 30 | 50 |
| `DB_POOL_MIN` | Minimum idle connections maintained | 2 | 5 | 10 |
| `DB_IDLE_TIMEOUT_MS` | Time before idle connection is closed | 30000 | 30000 | 30000 |
| `DB_CONNECTION_TIMEOUT_MS` | Timeout when acquiring connection | 5000 | 5000 | 5000 |

### Worker Pool Parameters

| Parameter | Description | Dev | Demo | Prod |
|-----------|-------------|-----|------|------|
| `DB_WORKER_POOL_MAX` | Maximum connections in worker pool | 10 | 20 | 30 |
| `DB_WORKER_POOL_MIN` | Minimum idle connections maintained | 1 | 3 | 5 |
| `DB_WORKER_IDLE_TIMEOUT_MS` | Time before idle connection is closed | 30000 | 30000 | 30000 |
| `DB_WORKER_CONNECTION_TIMEOUT_MS` | Timeout when acquiring connection | 5000 | 5000 | 5000 |

### Performance Parameters

| Parameter | Description | Dev | Demo | Prod |
|-----------|-------------|-----|------|------|
| `DB_SLOW_QUERY_MS` | Log queries slower than this (ms) | 5000 | 3000 | 2000 |

---

## PostgreSQL Server Configuration

### Recommended PostgreSQL Settings

#### Development
```sql
max_connections = 100
shared_buffers = 256MB
effective_cache_size = 1GB
work_mem = 4MB
maintenance_work_mem = 128MB
```

#### Demo/Staging
```sql
max_connections = 200
shared_buffers = 512MB
effective_cache_size = 2GB
work_mem = 8MB
maintenance_work_mem = 512MB
```

#### Production
```sql
max_connections = 500
shared_buffers = 2GB          # 25% of 8GB RAM
effective_cache_size = 6GB   # 75% of 8GB RAM
work_mem = 16MB
maintenance_work_mem = 1GB
```

### Calculating max_connections

**Formula**: 
```
max_connections = (DB_POOL_MAX + DB_WORKER_POOL_MAX) × Number_of_Instances + Buffer
```

**Examples**:
- **Single instance production**: (50 + 30) × 1 + 20 = 100 minimum
- **3 instances production**: (50 + 30) × 3 + 50 = 290 minimum
- **Recommended**: Add 20-30% buffer for admin connections, monitoring, etc.

---

## Monitoring & Tuning

### Key Metrics to Monitor

1. **Connection Pool Usage**
   - Active connections vs. max connections
   - Connection wait time
   - Connection timeout errors

2. **PostgreSQL Metrics**
   - Total active connections
   - Connection wait time
   - Lock contention

3. **Application Metrics**
   - API response times
   - Worker processing times
   - "Too many clients" errors

### Tuning Guidelines

**Increase pool size if**:
- Frequent connection timeout errors
- High connection wait times
- "Too many clients" errors

**Decrease pool size if**:
- Many idle connections
- PostgreSQL memory pressure
- Low connection utilization

**Adjust worker pool if**:
- Workers frequently waiting for connections
- Worker processing delays
- High worker error rates

---

## Quick Reference: Complete .env Examples

### Development (.env.development)
```bash
# Database Connection
POSTGRES_HOST=localhost
POSTGRES_PORT=5432
POSTGRES_USER=your_user
POSTGRES_PASSWORD=your_password
POSTGRES_DB=your_db

# API Pool
DB_POOL_MAX=15
DB_POOL_MIN=2
DB_IDLE_TIMEOUT_MS=30000
DB_CONNECTION_TIMEOUT_MS=5000

# Worker Pool
DB_WORKER_POOL_MAX=10
DB_WORKER_POOL_MIN=1
DB_WORKER_IDLE_TIMEOUT_MS=30000
DB_WORKER_CONNECTION_TIMEOUT_MS=5000

# Performance
DB_SLOW_QUERY_MS=5000
```

### Demo/Staging (.env.demo)
```bash
# Database Connection
POSTGRES_HOST=demo-db.example.com
POSTGRES_PORT=5432
POSTGRES_USER=your_user
POSTGRES_PASSWORD=your_password
POSTGRES_DB=your_db

# API Pool
DB_POOL_MAX=30
DB_POOL_MIN=5
DB_IDLE_TIMEOUT_MS=30000
DB_CONNECTION_TIMEOUT_MS=5000

# Worker Pool
DB_WORKER_POOL_MAX=20
DB_WORKER_POOL_MIN=3
DB_WORKER_IDLE_TIMEOUT_MS=30000
DB_WORKER_CONNECTION_TIMEOUT_MS=5000

# Performance
DB_SLOW_QUERY_MS=3000
```

### Production (.env.production)
```bash
# Database Connection
POSTGRES_HOST=prod-db.example.com
POSTGRES_PORT=5432
POSTGRES_USER=your_user
POSTGRES_PASSWORD=your_password
POSTGRES_DB=your_db

# API Pool
DB_POOL_MAX=50
DB_POOL_MIN=10
DB_IDLE_TIMEOUT_MS=30000
DB_CONNECTION_TIMEOUT_MS=5000

# Worker Pool
DB_WORKER_POOL_MAX=30
DB_WORKER_POOL_MIN=5
DB_WORKER_IDLE_TIMEOUT_MS=30000
DB_WORKER_CONNECTION_TIMEOUT_MS=5000

# Performance
DB_SLOW_QUERY_MS=2000
```

---

## Troubleshooting

### Error: "sorry, too many clients already"

**Causes**:
1. PostgreSQL `max_connections` too low
2. Application pool sizes too high
3. Multiple application instances exceeding limit
4. Connection leaks in code

**Solutions**:
1. Increase PostgreSQL `max_connections`
2. Reduce application pool sizes
3. Check for connection leaks
4. Monitor active connections

### High Connection Wait Times

**Causes**:
1. Pool size too small for load
2. Long-running queries holding connections
3. Database server overloaded

**Solutions**:
1. Increase pool size
2. Optimize slow queries
3. Scale database server

### Worker Connection Errors

**Causes**:
1. Worker pool too small
2. Workers processing too many items concurrently
3. Long-running worker operations

**Solutions**:
1. Increase `DB_WORKER_POOL_MAX`
2. Reduce worker batch sizes
3. Optimize worker queries

---

## Best Practices

1. **Always set both pools**: Don't rely on defaults in production
2. **Monitor connections**: Track pool usage and PostgreSQL connections
3. **Start conservative**: Begin with lower values and increase based on metrics
4. **Test changes**: Always test pool size changes in staging first
5. **Document changes**: Keep track of pool size adjustments and reasons
6. **Set PostgreSQL limits**: Ensure `max_connections` accommodates all pools + buffer

---

## Summary Table

| Environment | API Pool Max | Worker Pool Max | Total | PostgreSQL Max |
|-------------|--------------|-----------------|-------|----------------|
| Development | 15 | 10 | 25 | 100 |
| Demo/Staging | 30 | 20 | 50 | 200 |
| Production | 50 | 30 | 80 | 300-500 |

**Note**: For multiple application instances, multiply total connections by number of instances.

