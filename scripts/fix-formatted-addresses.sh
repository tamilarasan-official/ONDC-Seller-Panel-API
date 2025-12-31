#!/bin/bash

# Script to fix formatted_address for all store_address records
# This script updates formatted_address by concatenating address components

set -e  # Exit on error

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Load only required database environment variables (skip multi-line values)
if [ -f .env ]; then
    # Extract only the database-related variables we need
    # This avoids issues with multi-line values like private keys
    while IFS='=' read -r key value; do
        # Skip comments and empty lines
        [[ "$key" =~ ^#.*$ ]] && continue
        [[ -z "$key" ]] && continue
        
        # Only process database-related variables
        case "$key" in
            POSTGRES_HOST|POSTGRES_PORT|POSTGRES_DB|POSTGRES_USER|POSTGRES_PASSWORD)
                # Remove leading/trailing whitespace and quotes
                value=$(echo "$value" | sed -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//' -e 's/^"//' -e 's/"$//' -e "s/^'//" -e "s/'$//")
                # Only export if value doesn't contain newlines (skip multi-line values)
                if [[ ! "$value" =~ $'\n' ]]; then
                    export "$key=$value"
                fi
                ;;
        esac
    done < <(grep -E '^(POSTGRES_HOST|POSTGRES_PORT|POSTGRES_DB|POSTGRES_USER|POSTGRES_PASSWORD)=' .env 2>/dev/null || true)
else
    echo -e "${RED}Error: .env file not found${NC}"
    exit 1
fi

# Database connection parameters
DB_HOST="${POSTGRES_HOST:-localhost}"
DB_PORT="${POSTGRES_PORT:-5432}"
DB_NAME="${POSTGRES_DB}"
DB_USER="${POSTGRES_USER}"
DB_PASSWORD="${POSTGRES_PASSWORD}"

# Validate required environment variables
if [ -z "$DB_NAME" ] || [ -z "$DB_USER" ] || [ -z "$DB_PASSWORD" ]; then
    echo -e "${RED}Error: Database credentials not found in .env file${NC}"
    echo "Required: POSTGRES_DB, POSTGRES_USER, POSTGRES_PASSWORD"
    exit 1
fi

echo -e "${GREEN}========================================${NC}"
echo -e "${GREEN}Fix Formatted Addresses Script${NC}"
echo -e "${GREEN}========================================${NC}"
echo ""
echo "Database: $DB_NAME"
echo "Host: $DB_HOST:$DB_PORT"
echo "User: $DB_USER"
echo ""

# Export password for psql
export PGPASSWORD="$DB_PASSWORD"

# Function to generate formatted address
# Format: address1, address2, address3, city, state, pincode, country
generate_formatted_address() {
    psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "$DB_NAME" -t -c "
        UPDATE store_address
        SET formatted_address = TRIM(
            CONCAT_WS(', ',
                NULLIF(TRIM(address1), ''),
                NULLIF(TRIM(address2), ''),
                NULLIF(TRIM(address3), ''),
                NULLIF(TRIM(city), ''),
                NULLIF(TRIM(state), ''),
                NULLIF(TRIM(pincode), ''),
                NULLIF(TRIM(country), '')
            )
        )
        WHERE formatted_address IS NULL 
           OR formatted_address = ''
           OR formatted_address != TRIM(
                CONCAT_WS(', ',
                    NULLIF(TRIM(address1), ''),
                    NULLIF(TRIM(address2), ''),
                    NULLIF(TRIM(address3), ''),
                    NULLIF(TRIM(city), ''),
                    NULLIF(TRIM(state), ''),
                    NULLIF(TRIM(pincode), ''),
                    NULLIF(TRIM(country), '')
                )
            );
    "
}

# Check connection
echo -e "${YELLOW}Checking database connection...${NC}"
if ! psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "$DB_NAME" -c "SELECT 1;" > /dev/null 2>&1; then
    echo -e "${RED}Error: Cannot connect to database${NC}"
    exit 1
fi
echo -e "${GREEN}✓ Database connection successful${NC}"
echo ""

# Count records before update
echo -e "${YELLOW}Counting records to update...${NC}"
TOTAL_COUNT=$(psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "$DB_NAME" -t -c "SELECT COUNT(*) FROM store_address;" | tr -d ' ')
echo "Total store_address records: $TOTAL_COUNT"

# Count records with missing or incorrect formatted_address
NEEDS_UPDATE=$(psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "$DB_NAME" -t -c "
    SELECT COUNT(*) 
    FROM store_address 
    WHERE formatted_address IS NULL 
       OR formatted_address = ''
       OR formatted_address != TRIM(
            CONCAT_WS(', ',
                NULLIF(TRIM(address1), ''),
                NULLIF(TRIM(address2), ''),
                NULLIF(TRIM(address3), ''),
                NULLIF(TRIM(city), ''),
                NULLIF(TRIM(state), ''),
                NULLIF(TRIM(pincode), ''),
                NULLIF(TRIM(country), '')
            )
        );
" | tr -d ' ')

echo "Records needing update: $NEEDS_UPDATE"
echo ""

if [ "$NEEDS_UPDATE" -eq 0 ]; then
    echo -e "${GREEN}✓ All formatted_address values are already correct!${NC}"
    exit 0
fi

# Ask for confirmation
read -p "Do you want to proceed with updating $NEEDS_UPDATE records? (yes/no): " confirm
if [ "$confirm" != "yes" ]; then
    echo "Update cancelled."
    exit 0
fi

echo ""
echo -e "${YELLOW}Updating formatted_address values...${NC}"

# Perform the update
UPDATED=$(generate_formatted_address 2>&1)

# Check if update was successful
if [ $? -eq 0 ]; then
    # Get actual count of updated records
    UPDATED_COUNT=$(psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "$DB_NAME" -t -c "
        SELECT COUNT(*) 
        FROM store_address 
        WHERE formatted_address IS NOT NULL 
          AND formatted_address != '';
    " | tr -d ' ')
    
    echo -e "${GREEN}✓ Update completed successfully!${NC}"
    echo "Updated records: $UPDATED_COUNT"
    
    # Show sample of updated addresses
    echo ""
    echo -e "${YELLOW}Sample of updated addresses:${NC}"
    psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "$DB_NAME" -c "
        SELECT 
            id,
            LEFT(formatted_address, 80) as formatted_address_preview
        FROM store_address
        ORDER BY id
        LIMIT 5;
    "
else
    echo -e "${RED}Error: Update failed${NC}"
    echo "$UPDATED"
    exit 1
fi

echo ""
echo -e "${GREEN}========================================${NC}"
echo -e "${GREEN}Script completed successfully!${NC}"
echo -e "${GREEN}========================================${NC}"

# Unset password
unset PGPASSWORD

