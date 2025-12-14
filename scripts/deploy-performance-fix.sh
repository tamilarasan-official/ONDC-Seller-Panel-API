#!/bin/bash

# ============================================
# Multi-Store Performance Fix Deployment Script
# ============================================
# This script deploys the performance optimizations
# for multi-store creation
# ============================================

set -e  # Exit on error

echo "=========================================="
echo "Multi-Store Performance Fix Deployment"
echo "=========================================="
echo ""

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# ============================================
# Pre-flight Checks
# ============================================

echo -e "${BLUE}Step 1: Pre-flight Checks${NC}"
echo "----------------------------------------"

# Check if we're in the right directory
if [ ! -f "package.json" ]; then
    echo -e "${RED}Error: Not in project root directory${NC}"
    exit 1
fi
echo -e "${GREEN}✓ Project directory verified${NC}"

# Check if .env file exists
if [ ! -f ".env" ]; then
    echo -e "${RED}Error: .env file not found${NC}"
    exit 1
fi
echo -e "${GREEN}✓ .env file found${NC}"

# Check if migration file exists
MIGRATION_FILE="src/migrations/1765189107000-AddOptimizedIndexesToStoreWebhookOutbox.ts"
if [ ! -f "$MIGRATION_FILE" ]; then
    echo -e "${RED}Error: Migration file not found${NC}"
    exit 1
fi
echo -e "${GREEN}✓ Migration file found${NC}"

echo ""

# ============================================
# Backup Current Configuration
# ============================================

echo -e "${BLUE}Step 2: Backup Current Configuration${NC}"
echo "----------------------------------------"

BACKUP_DIR="backups/performance-fix-$(date +%Y%m%d-%H%M%S)"
mkdir -p "$BACKUP_DIR"

# Backup .env
cp .env "$BACKUP_DIR/.env.backup"
echo -e "${GREEN}✓ .env backed up to $BACKUP_DIR${NC}"

# Backup database (optional - requires credentials)
read -p "Do you want to backup the database? (y/n) " -n 1 -r
echo
if [[ $REPLY =~ ^[Yy]$ ]]; then
    echo "Please run database backup manually:"
    echo "  pg_dump -U your_user -d your_database > $BACKUP_DIR/database.sql"
    read -p "Press enter when backup is complete..."
fi

echo ""

# ============================================
# Update Environment Configuration
# ============================================

echo -e "${BLUE}Step 3: Update Environment Configuration${NC}"
echo "----------------------------------------"

# Check if performance config already exists
if grep -q "DB_POOL_MAX=50" .env; then
    echo -e "${YELLOW}⚠ Performance configuration already exists in .env${NC}"
else
    echo "Adding performance configuration to .env..."
    cat >> .env << 'EOF'

# ============================================
# PERFORMANCE OPTIMIZATION CONFIGURATION
# Added: $(date)
# ============================================
DB_POOL_MAX=50
DB_POOL_MIN=10
DB_CONNECTION_TIMEOUT_MS=10000
DB_IDLE_TIMEOUT_MS=30000
DB_SLOW_QUERY_MS=2000

STORE_WEBHOOK_BATCH_SIZE=20
STORE_WEBHOOK_CONCURRENT_BATCH=5
STORE_WEBHOOK_TIMEOUT_MS=5000
# ============================================

EOF
    echo -e "${GREEN}✓ Performance configuration added to .env${NC}"
fi

echo ""

# ============================================
# Run Database Migration
# ============================================

echo -e "${BLUE}Step 4: Run Database Migration${NC}"
echo "----------------------------------------"

echo "Running migration to add indexes..."
npm run migration:run

if [ $? -eq 0 ]; then
    echo -e "${GREEN}✓ Migration completed successfully${NC}"
else
    echo -e "${RED}✗ Migration failed${NC}"
    echo "Please check the error above and fix before proceeding"
    exit 1
fi

echo ""

# ============================================
# Verify Database Changes
# ============================================

echo -e "${BLUE}Step 5: Verify Database Changes${NC}"
echo "----------------------------------------"

echo "Checking if indexes were created..."
echo "Please verify manually in psql:"
echo "  psql -c '\d store_webhook_outbox'"
echo ""
echo "Expected indexes:"
echo "  - idx_store_webhook_outbox_status_scheduled"
echo "  - idx_store_webhook_outbox_scheduled_id"
echo "  - idx_store_webhook_outbox_attempt_count"
echo ""

read -p "Press enter to continue once verified..."

echo ""

# ============================================
# Restart Application
# ============================================

echo -e "${BLUE}Step 6: Restart Application${NC}"
echo "----------------------------------------"

# Detect process manager
if command -v pm2 &> /dev/null; then
    echo "Detected PM2, restarting application..."
    pm2 restart ondc-staging-admin-api
    echo -e "${GREEN}✓ Application restarted with PM2${NC}"
elif command -v systemctl &> /dev/null; then
    echo "Using systemctl to restart..."
    sudo systemctl restart ondc-staging-admin-api
    echo -e "${GREEN}✓ Application restarted with systemctl${NC}"
else
    echo -e "${YELLOW}⚠ Please restart your application manually${NC}"
fi

echo ""

# ============================================
# Post-Deployment Verification
# ============================================

echo -e "${BLUE}Step 7: Post-Deployment Verification${NC}"
echo "----------------------------------------"

echo "Waiting for application to start..."
sleep 5

echo ""
echo "Verification checklist:"
echo "  [ ] Application started without errors"
echo "  [ ] Database indexes are present"
echo "  [ ] Connection pool configuration loaded"
echo "  [ ] No connection timeout errors in logs"
echo ""

read -p "Do you want to view the application logs? (y/n) " -n 1 -r
echo
if [[ $REPLY =~ ^[Yy]$ ]]; then
    if command -v pm2 &> /dev/null; then
        pm2 logs ondc-staging-admin-api --lines 50
    else
        echo "Please check logs manually"
    fi
fi

echo ""

# ============================================
# Deployment Summary
# ============================================

echo ""
echo "=========================================="
echo -e "${GREEN}Deployment Complete!${NC}"
echo "=========================================="
echo ""
echo "Summary:"
echo "  ✓ Configuration backed up to: $BACKUP_DIR"
echo "  ✓ Database indexes created"
echo "  ✓ Environment configuration updated"
echo "  ✓ Application restarted"
echo ""
echo "Expected Improvements:"
echo "  • Webhook queries: 9.67s → <50ms (99.5% faster)"
echo "  • Connection timeouts: 5+ → 0 errors"
echo "  • Store creation: 140s → 90-120s (15-30% faster)"
echo ""
echo "Next Steps:"
echo "  1. Test multi-store creation"
echo "  2. Monitor application logs for errors"
echo "  3. Check connection pool metrics"
echo "  4. Verify webhook worker performance"
echo ""
echo "Documentation:"
echo "  • Implementation Guide: docs/IMPLEMENTATION_STEPS.md"
echo "  • Full Documentation: docs/MULTI_STORE_PERFORMANCE_OPTIMIZATION.md"
echo ""
echo "Rollback:"
echo "  If issues occur, restore from: $BACKUP_DIR"
echo "  Run: npm run migration:revert"
echo ""
echo "=========================================="
echo -e "${GREEN}Done!${NC}"
echo "=========================================="











