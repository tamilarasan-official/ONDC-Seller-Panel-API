#!/bin/bash

# Script to check logs for why an assignment might not be in the assignment table
# Usage: ./scripts/check-assignment-logs.sh ORD-364-7103

ORDER_CODE="${1:-ORD-364-7103}"

echo "=========================================="
echo "Assignment Log Diagnostic for: $ORDER_CODE"
echo "=========================================="
echo ""

# Check if order exists
echo "1. Checking if order exists in database..."
echo "   Run: SELECT id, order_code, status, created_at FROM \"order\" WHERE order_code = '$ORDER_CODE';"
echo ""

# Check if invoice exists and has delivery_reference_id
echo "2. Checking invoice and delivery_reference_id..."
echo "   Run: SELECT i.id, i.delivery_reference_id, i.agent_details, i.status, o.order_code"
echo "        FROM invoice i"
echo "        JOIN \"order\" o ON i.order_id = o.id"
echo "        WHERE o.order_code = '$ORDER_CODE' AND i.type = 'bill';"
echo ""

# Check application logs
echo "3. Checking application logs for this order..."
echo ""
echo "   Look for these log patterns:"
echo "   - 'Pushing order to delivery partner' (should contain order_code: $ORDER_CODE)"
echo "   - 'Delivery partner API failed' (indicates push failed)"
echo "   - 'Successfully saved delivery_reference_id' (indicates push succeeded)"
echo "   - 'Delivery partner API response structure unexpected' (indicates response issue)"
echo "   - 'Tazty Rider status' (indicates webhook received)"
echo "   - 'Saved agent_details' (indicates assignment data saved)"
echo ""

# Check for common issues
echo "4. Common issues to check:"
echo ""
echo "   a) Push to delivery partner failed:"
echo "      - Check logs for 'Delivery partner API failed'"
echo "      - Check if TAZTY_DELIVERY_PARTNER_API_BASE_URL is set"
echo "      - Check if TAZTY_DELIVERY_PARTNER_API_KEY is set"
echo "      - Check delivery partner API status"
echo ""
echo "   b) Push succeeded but delivery_reference_id not saved:"
echo "      - Check logs for 'Delivery partner API response structure unexpected'"
echo "      - Check if API response has different structure than expected"
echo ""
echo "   c) Webhook not received:"
echo "      - Check if delivery partner sent webhook"
echo "      - Check webhook endpoint: /orders/webhook/delivery-partner/rider-status"
echo "      - Check logs for 'Tazty Rider status'"
echo ""
echo "   d) Webhook received but processing failed:"
echo "      - Check logs for 'Order with external_ref ... not found'"
echo "      - Check logs for 'Invoice with delivery reference id ... not found'"
echo "      - Check if order_through is 'tazty'"
echo ""

# Generate grep command for logs
echo "5. To search application logs, run:"
echo ""
echo "   # Search for order push attempts"
echo "   grep -i 'Pushing order to delivery partner.*$ORDER_CODE' /path/to/logs/*.log"
echo ""
echo "   # Search for delivery partner API responses"
echo "   grep -i 'Delivery partner API.*$ORDER_CODE' /path/to/logs/*.log"
echo ""
echo "   # Search for webhook events"
echo "   grep -i 'Tazty Rider status.*$ORDER_CODE' /path/to/logs/*.log"
echo ""
echo "   # Search for assignment saves"
echo "   grep -i 'Saved agent_details.*$ORDER_CODE' /path/to/logs/*.log"
echo ""

# SQL diagnostic query
echo "6. Run this SQL query to check current state:"
echo ""
cat << 'EOF'
SELECT 
    o.id as order_id,
    o.order_code,
    o.status as order_status,
    o.created_at as order_created,
    i.id as invoice_id,
    i.delivery_reference_id,
    CASE 
        WHEN i.delivery_reference_id IS NULL THEN '❌ NOT PUSHED - No delivery_reference_id'
        WHEN i.delivery_reference_id IS NOT NULL AND i.agent_details IS NULL THEN '⚠️ PUSHED BUT NOT ASSIGNED - Has delivery_reference_id but no agent_details'
        WHEN i.agent_details IS NOT NULL THEN '✅ ASSIGNED - Has both delivery_reference_id and agent_details'
        ELSE '❓ UNKNOWN'
    END as assignment_status,
    i.agent_details,
    i.status as invoice_status,
    i.created_at as invoice_created
FROM "order" o
LEFT JOIN invoice i ON i.order_id = o.id AND i.type = 'bill'
WHERE o.order_code = 'ORD-364-7103'
ORDER BY i.created_at DESC;
EOF

echo ""
echo "=========================================="
echo "Note: The assignment table is in the delivery partner/mobile API service."
echo "This script checks if the order was pushed and if webhook was processed."
echo "=========================================="

