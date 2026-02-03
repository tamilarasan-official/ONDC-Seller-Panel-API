-- Diagnostic query to check order ORD-364-7103 assignment status
-- This helps identify why an assignment might not be in the assignment table

-- 1. Check if order exists
SELECT 
    o.id,
    o.order_code,
    o.external_order_id,
    o.status as order_status,
    o.delivery_type,
    o.created_at,
    o.updated_at
FROM "order" o
WHERE o.order_code = 'ORD-364-7103' OR o.external_order_id LIKE '%364-7103%'
ORDER BY o.created_at DESC;

-- 2. Check if invoice exists for this order
SELECT 
    i.id as invoice_id,
    i.code as invoice_code,
    i.type as invoice_type,
    i.status as invoice_status,
    i.delivery_reference_id,
    i.pickup_code,
    i.delivery_code,
    i.agent_details,
    i.tracking_id,
    i.created_at,
    i.updated_at,
    o.id as order_id,
    o.order_code
FROM invoice i
JOIN "order" o ON i.order_id = o.id
WHERE o.order_code = 'ORD-364-7103' OR o.external_order_id LIKE '%364-7103%'
ORDER BY i.created_at DESC;

-- 3. Check audit logs for this order
SELECT 
    al.id,
    al.type,
    al.status,
    al.created_at,
    o.order_code
FROM audit_log al
JOIN "order" o ON al.order_id = o.id
WHERE o.order_code = 'ORD-364-7103' OR o.external_order_id LIKE '%364-7103%'
ORDER BY al.created_at DESC;

-- 4. Check if delivery partner push was successful (delivery_reference_id should be set)
SELECT 
    CASE 
        WHEN i.delivery_reference_id IS NULL THEN 'NOT PUSHED - Invoice exists but delivery_reference_id is NULL'
        WHEN i.delivery_reference_id IS NOT NULL AND i.agent_details IS NULL THEN 'PUSHED BUT NOT ASSIGNED - Has delivery_reference_id but no agent_details'
        WHEN i.agent_details IS NOT NULL THEN 'ASSIGNED - Has both delivery_reference_id and agent_details'
        ELSE 'UNKNOWN'
    END as assignment_status,
    o.order_code,
    i.delivery_reference_id,
    i.agent_details,
    i.status as invoice_status
FROM invoice i
JOIN "order" o ON i.order_id = o.id
WHERE o.order_code = 'ORD-364-7103' OR o.external_order_id LIKE '%364-7103%'
ORDER BY i.created_at DESC;

