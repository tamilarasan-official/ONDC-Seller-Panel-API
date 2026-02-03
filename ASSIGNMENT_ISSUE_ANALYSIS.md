# Assignment Issue Analysis - ORD-364-7103

## Problem
Order ORD-364-7103 was assigned to rider "Thiru" but the assignment is not showing in the assignment table (rider API).

## Root Cause Analysis

### Issue 1: Invoice Lookup in Webhook Handler (CRITICAL)
**Location**: `src/orders/orders.service.ts:1893-1901`

The `deliveryPartnerRiderStatus` method has a strict invoice lookup that requires:
```typescript
const invoice = await this.invoiceRepository.findOne({
  where: {
    order: { id: order.id },
    type: 'bill',
    delivery_reference_id: delivery_reference_id
      ? String(delivery_reference_id)
      : undefined,  // ⚠️ ISSUE: If undefined, query might fail
  },
});
```

**Problem**: If `delivery_reference_id` is `null` or `undefined` in the webhook payload, the query condition becomes `delivery_reference_id: undefined`, which might not match invoices that have `delivery_reference_id: null`.

**Fix Required**: Make the `delivery_reference_id` condition optional:
```typescript
const invoiceWhere: any = {
  order: { id: order.id },
  type: 'bill',
};
if (delivery_reference_id) {
  invoiceWhere.delivery_reference_id = String(delivery_reference_id);
}
const invoice = await this.invoiceRepository.findOne({ where: invoiceWhere });
```

### Issue 2: Order Lookup Requires `order_through: 'tazty'`
**Location**: `src/orders/orders.service.ts:1884-1887`

```typescript
const order = await this.orderRepository.findOne({
  where: { order_code: external_ref, order_through: 'tazty' },
  relations: ['invoices', 'store'],
});
```

**Problem**: If the order was created through a different channel (not 'tazty'), it won't be found, and the webhook will fail silently.

**Fix Required**: Make `order_through` optional or check multiple values:
```typescript
const order = await this.orderRepository.findOne({
  where: { 
    order_code: external_ref,
    // Remove order_through restriction or make it optional
  },
  relations: ['invoices', 'store'],
});
```

### Issue 3: Delivery Reference ID Not Saved
**Location**: `src/invoices/invoices.service.ts:479-486`

```typescript
const delivery_order: any = data?.data?.order;
if (delivery_order) {
  invoice.delivery_reference_id = delivery_order.id.toString();
  // ...
}
```

**Problem**: If the API response structure is different (e.g., `data.order` instead of `data.data.order`), the `delivery_reference_id` won't be saved, causing webhook lookup to fail.

**Fix Required**: Add better error handling and logging:
```typescript
const delivery_order: any = data?.data?.order || data?.order;
if (delivery_order) {
  invoice.delivery_reference_id = delivery_order.id.toString();
  invoice.pickup_code = pickup_code;
  invoice.delivery_code = delivery_code;
  await this.invoiceRepository.save(invoice);
  logger.log(`Delivery reference ID saved: ${invoice.delivery_reference_id}`);
} else {
  logger.error(`Delivery partner API response structure unexpected: ${JSON.stringify(data)}`);
  // Still save invoice but log the issue
  await this.invoiceRepository.save(invoice);
}
```

### Issue 4: Silent Failure in Push
**Location**: `src/invoices/invoices.service.ts:390-492`

The `pushtoDeliveryPartner` method returns a `ResponseDto` but doesn't throw an error. If the push fails, the invoice generation continues, but the order is never sent to the delivery partner.

**Fix Required**: Add logging and potentially throw or handle the error:
```typescript
const pushResult = await this.pushtoDeliveryPartner(order, savedInvoice, deliveryItems);
if (!pushResult.success) {
  logger.error(`Failed to push order ${order.order_code} to delivery partner: ${pushResult.message}`);
  // Optionally: throw error or handle gracefully
}
```

## Diagnostic Steps

1. **Run the SQL diagnostic query** (`scripts/check-order-assignment.sql`) to check:
   - If order exists
   - If invoice exists
   - If `delivery_reference_id` is set
   - If `agent_details` is set

2. **Check application logs** for:
   - "Pushing order to delivery partner" - confirms push was attempted
   - "Delivery partner API response" - confirms API response structure
   - "Tazty Rider status" - confirms webhook was received
   - "Order with external_ref ... not found" - confirms order lookup failed
   - "Invoice with delivery reference id ... not found" - confirms invoice lookup failed

3. **Check delivery partner API logs** to verify:
   - Order was received
   - Assignment was created
   - Webhook was sent

## Recommended Fixes

### Fix 1: Improve Invoice Lookup in Webhook
```typescript
// Make delivery_reference_id optional in lookup
const invoiceWhere: any = {
  order: { id: order.id },
  type: 'bill',
};
if (delivery_reference_id) {
  invoiceWhere.delivery_reference_id = String(delivery_reference_id);
} else {
  // If no delivery_reference_id, find the most recent bill invoice
  invoiceWhere.delivery_reference_id = IsNull();
}
const invoice = await this.invoiceRepository.findOne({ 
  where: invoiceWhere,
  order: { created_at: 'DESC' } // Get most recent if multiple
});
```

### Fix 2: Improve Order Lookup
```typescript
// Remove order_through restriction or make it flexible
const order = await this.orderRepository.findOne({
  where: { order_code: external_ref },
  relations: ['invoices', 'store'],
});
```

### Fix 3: Better Error Handling and Logging
- Add comprehensive logging at each step
- Log the full webhook payload
- Log the invoice lookup query
- Log any failures with context

### Fix 4: Handle Multiple Response Structures
```typescript
// Try multiple response structure patterns
const delivery_order = data?.data?.order || data?.order || data?.data;
if (delivery_order?.id) {
  invoice.delivery_reference_id = delivery_order.id.toString();
}
```

## Testing Checklist

- [ ] Verify order exists in database
- [ ] Verify invoice exists and has `delivery_reference_id`
- [ ] Verify webhook is being received
- [ ] Verify order lookup succeeds
- [ ] Verify invoice lookup succeeds
- [ ] Verify agent_details is saved
- [ ] Check delivery partner API logs
- [ ] Test with different order_through values
- [ ] Test with null delivery_reference_id

