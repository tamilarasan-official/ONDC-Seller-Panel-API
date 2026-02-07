#!/bin/bash

# ============================================================
# Delete Store Products and Categories - Runnable Script
# ============================================================
# This script safely deletes all products and categories for a selected store
#
# Usage:
#   ./scripts/delete-store-products-categories.sh [STORE_ID]
#
# Or run interactively:
#   ./scripts/delete-store-products-categories.sh
# ============================================================

set -e  # Exit on error

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Load database configuration from .env file
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
ENV_FILE="$PROJECT_ROOT/.env"

if [ ! -f "$ENV_FILE" ]; then
    echo -e "${RED}Error: .env file not found at $ENV_FILE${NC}"
    exit 1
fi

# Load database and AWS environment variables (handle special characters in values)
while IFS='=' read -r key value; do
    # Skip comments and empty lines
    [[ "$key" =~ ^#.*$ ]] && continue
    [[ -z "$key" ]] && continue
    
    # Process database and AWS-related variables
    case "$key" in
        POSTGRES_HOST|POSTGRES_PORT|POSTGRES_DB|POSTGRES_USER|POSTGRES_PASSWORD|AWS_BUCKET_NAME|AWS_BUCKET_URL|AWS_ENV_NAME|AWS_ACCESS_KEY_ID|AWS_SECRET_ACCESS_KEY|AWS_REGION)
            # Remove leading/trailing whitespace and quotes
            value=$(echo "$value" | sed -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//' -e 's/^"//' -e 's/"$//' -e "s/^'//" -e "s/'$//")
            # Only export if value doesn't contain newlines (skip multi-line values)
            if [[ ! "$value" =~ $'\n' ]]; then
                export "$key=$value"
            fi
            ;;
    esac
done < <(grep -E '^(POSTGRES_HOST|POSTGRES_PORT|POSTGRES_DB|POSTGRES_USER|POSTGRES_PASSWORD|AWS_BUCKET_NAME|AWS_BUCKET_URL|AWS_ENV_NAME|AWS_ACCESS_KEY_ID|AWS_SECRET_ACCESS_KEY|AWS_REGION)=' "$ENV_FILE" 2>/dev/null || true)

# Check if required variables are set
if [ -z "$POSTGRES_HOST" ] || [ -z "$POSTGRES_PORT" ] || [ -z "$POSTGRES_DB" ] || [ -z "$POSTGRES_USER" ] || [ -z "$POSTGRES_PASSWORD" ]; then
    echo -e "${RED}Error: Required database environment variables not found in .env${NC}"
    echo "Required: POSTGRES_HOST, POSTGRES_PORT, POSTGRES_DB, POSTGRES_USER, POSTGRES_PASSWORD"
    exit 1
fi

# Get store ID from command line argument or prompt
if [ -n "$1" ]; then
    STORE_ID="$1"
else
    echo -e "${BLUE}Enter the Store ID to delete products and categories for:${NC}"
    read -p "Store ID: " STORE_ID
fi

# Validate store ID is a number
if ! [[ "$STORE_ID" =~ ^[0-9]+$ ]]; then
    echo -e "${RED}Error: Store ID must be a number${NC}"
    exit 1
fi

echo ""
echo -e "${YELLOW}============================================================${NC}"
echo -e "${YELLOW}WARNING: This will DELETE ALL products and categories${NC}"
echo -e "${YELLOW}for Store ID: ${RED}$STORE_ID${NC}"
echo -e "${YELLOW}============================================================${NC}"
echo ""
echo -e "${BLUE}This will delete:${NC}"
echo "  - All products and their related data (images, variants, inventory, etc.)"
echo "  - All product categories and their attributes"
echo "  - All customization categories"
echo "  - All product addons, variants, and attributes"
echo ""
echo -e "${RED}This action CANNOT be undone!${NC}"
echo ""
read -p "Are you sure you want to continue? (type 'yes' to confirm): " CONFIRM

if [ "$CONFIRM" != "yes" ]; then
    echo -e "${YELLOW}Operation cancelled.${NC}"
    exit 0
fi

echo ""
echo -e "${BLUE}Connecting to database...${NC}"
echo "  Host: $POSTGRES_HOST"
echo "  Port: $POSTGRES_PORT"
echo "  Database: $POSTGRES_DB"
echo "  User: $POSTGRES_USER"
echo ""

# Set PGPASSWORD for database operations (needed for checks and main deletion)
export PGPASSWORD="$POSTGRES_PASSWORD"

# ============================================================
# Pre-check: Block deletion if any ACTIVE orders exist
# (allow deletion when there are no orders, or all are completed/cancelled)
# ============================================================
ORDER_CHECK_SQL=$(cat <<EOF
SELECT COUNT(*)
FROM "order"
WHERE "storeId" = $STORE_ID
  AND status NOT IN ('completed', 'cancelled');
EOF
)

OPEN_ORDER_COUNT_RAW=$(psql -h "$POSTGRES_HOST" -p "$POSTGRES_PORT" -U "$POSTGRES_USER" -d "$POSTGRES_DB" -t -c "$ORDER_CHECK_SQL" 2>/dev/null | tr -d '[:space:]')

if [ -z "$OPEN_ORDER_COUNT_RAW" ]; then
    echo -e "${RED}Error: Unable to check existing orders for store $STORE_ID.${NC}"
    echo -e "${YELLOW}Aborting to avoid accidental data loss. Please verify DB connectivity and try again.${NC}"
    exit 1
fi

if [ "$OPEN_ORDER_COUNT_RAW" -gt 0 ]; then
    echo ""
    echo -e "${YELLOW}Found $OPEN_ORDER_COUNT_RAW active order(s) for store ID $STORE_ID (status not completed/cancelled).${NC}"
    echo -e "${RED}Product and category deletion is blocked while active orders exist for the store.${NC}"
    echo -e "${YELLOW}No products or categories were deleted.${NC}"
    exit 0
fi

# ============================================================
# Pre-check: If there are no products and no categories, exit gracefully
# ============================================================
PRODUCT_COUNT_RAW=$(psql -h "$POSTGRES_HOST" -p "$POSTGRES_PORT" -U "$POSTGRES_USER" -d "$POSTGRES_DB" -t -c "SELECT COUNT(*) FROM product WHERE \"storeId\" = $STORE_ID;" 2>/dev/null | tr -d '[:space:]')
CATEGORY_COUNT_RAW=$(psql -h "$POSTGRES_HOST" -p "$POSTGRES_PORT" -U "$POSTGRES_USER" -d "$POSTGRES_DB" -t -c "SELECT COUNT(*) FROM product_category WHERE \"storeId\" = $STORE_ID;" 2>/dev/null | tr -d '[:space:]')

if [ -z "$PRODUCT_COUNT_RAW" ] || [ -z "$CATEGORY_COUNT_RAW" ]; then
    echo -e "${RED}Error: Unable to check existing products/categories for store $STORE_ID.${NC}"
    echo -e "${YELLOW}Aborting to avoid accidental data loss. Please verify DB connectivity and try again.${NC}"
    exit 1
fi

if [ "$PRODUCT_COUNT_RAW" -eq 0 ] && [ "$CATEGORY_COUNT_RAW" -eq 0 ]; then
    echo ""
    echo -e "${YELLOW}No products or categories found for store ID $STORE_ID.${NC}"
    echo -e "${YELLOW}Nothing to delete. Exiting without making any changes.${NC}"
    exit 0
fi

# ============================================================
# Proceed with deletion (no orders found, and data exists)
# ============================================================

# Create temporary SQL file with store ID replaced
TEMP_SQL=$(mktemp)
trap "rm -f $TEMP_SQL" EXIT

# Generate SQL with store ID replaced
cat > "$TEMP_SQL" <<EOF
-- Delete Store Products and Categories
-- Store ID: $STORE_ID
-- Generated at: $(date)

BEGIN;

-- ============================================================
-- Track per-table row counts before and after deletion
-- ============================================================
CREATE TEMP TABLE IF NOT EXISTS delete_stats (
    table_name text PRIMARY KEY,
    before_count integer DEFAULT 0,
    after_count integer DEFAULT 0
);

INSERT INTO delete_stats(table_name, before_count)
VALUES
    ('product', (SELECT COUNT(*) FROM product WHERE "storeId" = $STORE_ID)),
    ('product_category', (SELECT COUNT(*) FROM product_category WHERE "storeId" = $STORE_ID)),
    ('product_image', (
        SELECT COUNT(*) 
        FROM product_image pi
        INNER JOIN product p ON pi."productId" = p.id
        WHERE p."storeId" = $STORE_ID
    )),
    ('product_variant', (
        SELECT COUNT(*)
        FROM product_variant pv
        INNER JOIN product p ON pv."productId" = p.id
        WHERE p."storeId" = $STORE_ID
    )),
    ('product_inventory', (
        SELECT COUNT(*)
        FROM product_inventory inv
        LEFT JOIN product p ON inv."productId" = p.id
        LEFT JOIN product_variant pv ON inv."productVariantId" = pv.id
        LEFT JOIN product_addon pa ON inv."productAddonId" = pa.id
        WHERE (p."storeId" = $STORE_ID OR pv."productId" IN (SELECT id FROM product WHERE "storeId" = $STORE_ID)
               OR pa."productId" IN (SELECT id FROM product WHERE "storeId" = $STORE_ID))
    )),
    ('product_additional_information', (
        SELECT COUNT(*)
        FROM product_additional_information pai
        WHERE pai.id IN (
            SELECT DISTINCT "product_additional_information_id"
            FROM product
            WHERE "storeId" = $STORE_ID
              AND "product_additional_information_id" IS NOT NULL
        )
    )),
    ('customization_category', (
        SELECT COUNT(*) FROM customization_category cc
        INNER JOIN product p ON cc."productId" = p.id
        WHERE p."storeId" = $STORE_ID
    )),
    ('customization_category_config', (
        SELECT COUNT(*)
        FROM customization_category_config ccc
        INNER JOIN customization_category cc ON ccc.customization_category_id = cc.id
        INNER JOIN product p ON cc."productId" = p.id
        WHERE p."storeId" = $STORE_ID
    )),
    ('product_addon', (
        SELECT COUNT(*) FROM product_addon pa
        INNER JOIN product p ON pa."productId" = p.id
        WHERE p."storeId" = $STORE_ID
    )),
    ('product_attribute', (
        SELECT COUNT(*) FROM product_attribute pat
        INNER JOIN product p ON pat."productId" = p.id
        WHERE p."storeId" = $STORE_ID
    )),
    ('product_tag', (
        SELECT COUNT(*) FROM product_tag pt
        INNER JOIN product p ON pt."productId" = p.id
        WHERE p."storeId" = $STORE_ID
    )),
    ('product_manufacturer', (
        SELECT COUNT(*)
        FROM product_manufacturer pm
        WHERE pm.id IN (
            SELECT DISTINCT "product_manufacturer_id"
            FROM product
            WHERE "storeId" = $STORE_ID
              AND "product_manufacturer_id" IS NOT NULL
        )
    )),
    ('product_config_timings', (
        SELECT COUNT(*)
        FROM product_config_timings pct
        INNER JOIN product p ON pct.product_id = p.id
        WHERE p."storeId" = $STORE_ID
    )),
    ('product_category_attribute', (
        SELECT COUNT(*)
        FROM product_category_attribute pca
        INNER JOIN product_category pc ON pca."productCategoryId" = pc.id
        WHERE pc."storeId" = $STORE_ID
    )),
    ('field_attribute', (
        SELECT COUNT(*)
        FROM field_attribute fa
        INNER JOIN product_category pc ON fa."productCategoryId" = pc.id
        WHERE pc."storeId" = $STORE_ID
    ))
ON CONFLICT (table_name) DO UPDATE SET before_count = EXCLUDED.before_count;

-- ============================================================
-- STEP 1: Delete Product-Related Data (in dependency order)
-- ============================================================

-- 1.1 Delete product_config_timings (join table for many-to-many)
DELETE FROM product_config_timings
WHERE product_id IN (
    SELECT id FROM product WHERE "storeId" = $STORE_ID
);

-- 1.2 Delete product_variant_combination (references product_variants)
DELETE FROM product_variant_combination
WHERE "productVariantId" IN (
    SELECT id FROM product_variant
    WHERE "productId" IN (
        SELECT id FROM product WHERE "storeId" = $STORE_ID
    )
);

-- 1.3 Delete product_inventory (can reference product, product_variant, or product_addon)
DELETE FROM product_inventory
WHERE "productId" IN (
    SELECT id FROM product WHERE "storeId" = $STORE_ID
)
OR "productVariantId" IN (
    SELECT id FROM product_variant
    WHERE "productId" IN (
        SELECT id FROM product WHERE "storeId" = $STORE_ID
    )
)
OR "productAddonId" IN (
    SELECT id FROM product_addon
    WHERE "productId" IN (
        SELECT id FROM product WHERE "storeId" = $STORE_ID
    )
);

DELETE FROM product_variant
WHERE "productId" IN (
    SELECT id FROM product WHERE "storeId" = $STORE_ID
);

-- 1.5 Delete customization_category (references product)
DELETE FROM customization_category
WHERE "productId" IN (
    SELECT id FROM product WHERE "storeId" = $STORE_ID
);

-- 1.6 Delete product_addon (references product)
DELETE FROM product_addon
WHERE "productId" IN (
    SELECT id FROM product WHERE "storeId" = $STORE_ID
);

-- 1.7 Delete product_attribute (references product)
DELETE FROM product_attribute
WHERE "productId" IN (
    SELECT id FROM product WHERE "storeId" = $STORE_ID
);

-- 1.8 Delete product_image (references product)
DELETE FROM product_image
WHERE "productId" IN (
    SELECT id FROM product WHERE "storeId" = $STORE_ID
);

-- 1.9 Delete product_tag (references product)
DELETE FROM product_tag
WHERE "productId" IN (
    SELECT id FROM product WHERE "storeId" = $STORE_ID
);

-- 1.11 Delete product_manufacturer (references product via OneToOne)
DELETE FROM product_manufacturer
WHERE id IN (
    SELECT "product_manufacturer_id" FROM product 
    WHERE "storeId" = $STORE_ID 
    AND "product_manufacturer_id" IS NOT NULL
);

-- 1.12 Delete product_additional_information (references product via OneToOne)
-- Need to nullify foreign key in product first because FK is ON DELETE NO ACTION
-- Use a temporary table to hold IDs to delete, since CTE scope is per-statement
CREATE TEMP TABLE IF NOT EXISTS to_delete_additional_info AS
SELECT DISTINCT "product_additional_information_id" AS id
FROM product
WHERE "storeId" = $STORE_ID
  AND "product_additional_information_id" IS NOT NULL;

UPDATE product
SET "product_additional_information_id" = NULL
WHERE "storeId" = $STORE_ID
  AND "product_additional_information_id" IN (SELECT id FROM to_delete_additional_info);

DELETE FROM product_additional_information
WHERE id IN (SELECT id FROM to_delete_additional_info);

DROP TABLE IF EXISTS to_delete_additional_info;

-- 1.13 Delete products (main table)
DELETE FROM product
WHERE "storeId" = $STORE_ID;

-- ============================================================
-- STEP 2: Delete Product Category-Related Data
-- ============================================================

-- 2.1 Delete product_category_attribute (references product_category)
DELETE FROM product_category_attribute
WHERE "productCategoryId" IN (
    SELECT id FROM product_category WHERE "storeId" = $STORE_ID
);

-- 2.2 Delete field_attribute (references product_category)
DELETE FROM field_attribute
WHERE "productCategoryId" IN (
    SELECT id FROM product_category WHERE "storeId" = $STORE_ID
);

DELETE FROM product_category
WHERE "storeId" = $STORE_ID;

-- ============================================================
-- Verification & Per-table Deletion Summary
-- ============================================================

-- Update after_count for each tracked table
UPDATE delete_stats
SET after_count = sub.cnt
FROM (
    SELECT 'product' AS table_name, COUNT(*) AS cnt
    FROM product
    WHERE "storeId" = $STORE_ID

    UNION ALL
    SELECT 'product_category' AS table_name, COUNT(*) AS cnt
    FROM product_category
    WHERE "storeId" = $STORE_ID

    UNION ALL
    SELECT 'product_image' AS table_name, COUNT(*) AS cnt
    FROM product_image pi
    INNER JOIN product p ON pi."productId" = p.id
    WHERE p."storeId" = $STORE_ID

    UNION ALL
    SELECT 'product_variant' AS table_name, COUNT(*) AS cnt
    FROM product_variant pv
    INNER JOIN product p ON pv."productId" = p.id
    WHERE p."storeId" = $STORE_ID

    UNION ALL
    SELECT 'product_inventory' AS table_name, COUNT(*) AS cnt
    FROM product_inventory inv
    LEFT JOIN product p ON inv."productId" = p.id
    LEFT JOIN product_variant pv ON inv."productVariantId" = pv.id
    LEFT JOIN product_addon pa ON inv."productAddonId" = pa.id
    WHERE (p."storeId" = $STORE_ID OR pv."productId" IN (SELECT id FROM product WHERE "storeId" = $STORE_ID)
           OR pa."productId" IN (SELECT id FROM product WHERE "storeId" = $STORE_ID))

    UNION ALL
    SELECT 'product_additional_information' AS table_name, COUNT(*) AS cnt
    FROM product_additional_information pai
    WHERE pai.id IN (
        SELECT DISTINCT "product_additional_information_id"
        FROM product
        WHERE "storeId" = $STORE_ID
          AND "product_additional_information_id" IS NOT NULL
    )

    UNION ALL
    SELECT 'customization_category' AS table_name, COUNT(*) AS cnt
    FROM customization_category cc
    INNER JOIN product p ON cc."productId" = p.id
    WHERE p."storeId" = $STORE_ID

    UNION ALL
    SELECT 'customization_category_config' AS table_name, COUNT(*) AS cnt
    FROM customization_category_config ccc
    INNER JOIN customization_category cc ON ccc.customization_category_id = cc.id
    INNER JOIN product p ON cc."productId" = p.id
    WHERE p."storeId" = $STORE_ID

    UNION ALL
    SELECT 'product_addon' AS table_name, COUNT(*) AS cnt
    FROM product_addon pa
    INNER JOIN product p ON pa."productId" = p.id
    WHERE p."storeId" = $STORE_ID

    UNION ALL
    SELECT 'product_attribute' AS table_name, COUNT(*) AS cnt
    FROM product_attribute pat
    INNER JOIN product p ON pat."productId" = p.id
    WHERE p."storeId" = $STORE_ID

    UNION ALL
    SELECT 'product_tag' AS table_name, COUNT(*) AS cnt
    FROM product_tag pt
    INNER JOIN product p ON pt."productId" = p.id
    WHERE p."storeId" = $STORE_ID

    UNION ALL
    SELECT 'product_manufacturer' AS table_name, COUNT(*) AS cnt
    FROM product_manufacturer pm
    WHERE pm.id IN (
        SELECT DISTINCT "product_manufacturer_id"
        FROM product
        WHERE "storeId" = $STORE_ID
          AND "product_manufacturer_id" IS NOT NULL
    )

    UNION ALL
    SELECT 'product_config_timings' AS table_name, COUNT(*) AS cnt
    FROM product_config_timings pct
    INNER JOIN product p ON pct.product_id = p.id
    WHERE p."storeId" = $STORE_ID

    UNION ALL
    SELECT 'product_category_attribute' AS table_name, COUNT(*) AS cnt
    FROM product_category_attribute pca
    INNER JOIN product_category pc ON pca."productCategoryId" = pc.id
    WHERE pc."storeId" = $STORE_ID

    UNION ALL
    SELECT 'field_attribute' AS table_name, COUNT(*) AS cnt
    FROM field_attribute fa
    INNER JOIN product_category pc ON fa."productCategoryId" = pc.id
    WHERE pc."storeId" = $STORE_ID
) AS sub
WHERE delete_stats.table_name = sub.table_name;

-- Show per-table deletion summary
SELECT 
    table_name,
    before_count,
    after_count,
    (before_count - after_count) AS deleted_count
FROM delete_stats
ORDER BY table_name;

COMMIT;

EOF

# Function to list product image URLs (for manual deletion)
delete_images_from_s3() {
    local store_id=$1
    echo -e "${BLUE}Fetching product image URLs from database...${NC}"
    
    # Query to get all product image URLs, thumbnail images, and variant images
    IMAGE_QUERY=$(cat <<EOF
SELECT 
    pi.image as image_url
FROM product_image pi
INNER JOIN product p ON pi."productId" = p.id
WHERE p."storeId" = $store_id
UNION
SELECT 
    p.thumbnail_image as image_url
FROM product p
WHERE p."storeId" = $store_id 
  AND p.thumbnail_image IS NOT NULL 
  AND p.thumbnail_image != ''
UNION
SELECT 
    pv.image as image_url
FROM product_variant pv
INNER JOIN product p ON pv."productId" = p.id
WHERE p."storeId" = $store_id
  AND pv.image IS NOT NULL 
  AND pv.image != '';
EOF
)
    
    # Get image URLs from database
    IMAGE_URLS=$(psql -h "$POSTGRES_HOST" -p "$POSTGRES_PORT" -U "$POSTGRES_USER" -d "$POSTGRES_DB" -t -c "$IMAGE_QUERY" 2>/dev/null | grep -v '^$' | sed 's/^[[:space:]]*//;s/[[:space:]]*$//')
    
    if [ -z "$IMAGE_URLS" ]; then
        echo -e "${YELLOW}No product images found for store $store_id${NC}"
        return 0
    fi

    local image_count
    image_count=$(echo "$IMAGE_URLS" | wc -l)

    echo -e "${BLUE}Found $image_count image(s) for store $store_id.${NC}"
    echo -e "${BLUE}Image URLs (delete manually from the bucket):${NC}"
    echo "$IMAGE_URLS"
}

# Set PGPASSWORD for database operations
export PGPASSWORD="$POSTGRES_PASSWORD"

# Step 1: List product image URLs (no automatic S3 deletion)
echo ""
echo -e "${BLUE}Step 1: Listing product image URLs (no S3 deletion will be performed)...${NC}"
delete_images_from_s3 "$STORE_ID"
echo ""

echo ""
echo -e "${BLUE}Step 2: Executing database deletion queries...${NC}"
echo ""

# Execute SQL and capture output
SQL_OUTPUT=$(psql -h "$POSTGRES_HOST" -p "$POSTGRES_PORT" -U "$POSTGRES_USER" -d "$POSTGRES_DB" -f "$TEMP_SQL" 2>&1)
SQL_EXIT_CODE=$?

# Check for errors in output
if echo "$SQL_OUTPUT" | grep -qi "ERROR\|ROLLBACK"; then
    echo ""
    echo -e "${RED}✗ Error occurred during deletion!${NC}"
    echo ""
    echo -e "${YELLOW}SQL Errors:${NC}"
    echo "$SQL_OUTPUT" | grep -i "ERROR" | head -5
    echo ""
    echo -e "${YELLOW}Transaction was rolled back. No changes were made to the database.${NC}"
    exit 1
fi

# Show per-table deletion summary from SQL output (delete_stats SELECT)
echo ""
echo -e "${BLUE}Per-table deletion summary:${NC}"
echo "$SQL_OUTPUT" | awk '/table_name/{flag=1} flag'

# Verify deletion was successful (high-level products/categories check)
echo ""
echo -e "${BLUE}Verifying deletion...${NC}"

# Run verification query
VERIFY_SQL=$(cat <<EOF
SELECT 
    'Products' as type, COUNT(*) as count
FROM product
WHERE "storeId" = $STORE_ID
UNION ALL
SELECT 
    'Categories', COUNT(*)
FROM product_category
WHERE "storeId" = $STORE_ID;
EOF
)

VERIFY_RESULT=$(psql -h "$POSTGRES_HOST" -p "$POSTGRES_PORT" -U "$POSTGRES_USER" -d "$POSTGRES_DB" -t -c "$VERIFY_SQL" 2>/dev/null)

# Extract counts
PRODUCT_COUNT=$(echo "$VERIFY_RESULT" | head -1 | awk '{print $NF}')
CATEGORY_COUNT=$(echo "$VERIFY_RESULT" | tail -1 | awk '{print $NF}')

# Display verification results
echo "$VERIFY_RESULT" | grep -v '^$'

# Check if deletion was successful
if [ "$PRODUCT_COUNT" -eq 0 ] && [ "$CATEGORY_COUNT" -eq 0 ]; then
    echo ""
    echo -e "${GREEN}✓ Deletion completed successfully!${NC}"
    echo -e "${GREEN}All products and categories have been deleted.${NC}"
else
    echo ""
    echo -e "${RED}✗ Deletion incomplete!${NC}"
    if [ "$PRODUCT_COUNT" -gt 0 ]; then
        echo -e "${RED}  - $PRODUCT_COUNT product(s) still remain${NC}"
    fi
    if [ "$CATEGORY_COUNT" -gt 0 ]; then
        echo -e "${RED}  - $CATEGORY_COUNT categor(ies) still remain${NC}"
    fi
    echo ""
    echo -e "${YELLOW}Please check the SQL errors above and try again.${NC}"
    exit 1
fi

