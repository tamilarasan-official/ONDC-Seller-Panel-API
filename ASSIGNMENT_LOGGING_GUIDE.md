# Assignment Logging Guide

## Current Logging Status

### ✅ Logs That Exist

1. **Order Push to Delivery Partner** (`pushtoDeliveryPartner`)
   - ✅ `Pushing order to delivery partner: {payload}` - Shows full payload being sent
   - ✅ `Delivery partner API failed for order {order_code}: {status} - {error}` - Shows API failures
   - ✅ `Successfully saved delivery_reference_id {id} for invoice {invoice_id}, order {order_code}` - Confirms successful push
   - ✅ `Delivery partner API response structure unexpected for order {order_code}. Response: {data}` - Shows response structure issues
   - ✅ `Invoice {invoice_id} saved without delivery_reference_id - webhook lookup may fail` - Warns about missing reference

2. **Webhook Processing** (`deliveryPartnerRiderStatus`)
   - ✅ `Tazty Rider status : {payload}` - Shows webhook received (in controller)
   - ✅ `Delivery partner rider status Initiated` - Confirms webhook processing started
   - ✅ `Order {external_ref} not found with order_through='tazty', trying without restriction` - Shows order lookup fallback
   - ✅ `Looking for invoice with delivery_reference_id: {id}` - Shows invoice lookup
   - ✅ `Saved agent_details for invoice {invoice_id}: {agent_details}` - Confirms assignment data saved
   - ✅ `Successfully updated rider assignment for order {order_code}, invoice {invoice_id}, status: {status}` - Confirms complete processing

3. **Invoice Generation** (`generateInvoice`)
   - ✅ `[GENERATE_INVOICE] Attempting to push order {order_code} to delivery partner` - Shows push attempt
   - ✅ `[GENERATE_INVOICE] Failed to push order {order_code} to delivery partner: {message}` - Shows push failure
   - ✅ `[GENERATE_INVOICE] Successfully pushed order {order_code} to delivery partner` - Shows push success

### ❌ Logs That Are Missing (Now Added)

1. **Push Result Tracking** - Now logs whether push succeeded or failed
2. **Better Error Context** - Now includes order_code in all error messages

## How to Check Logs for Assignment Issues

### Step 1: Check if Order Was Pushed

Search for:
```bash
grep "Pushing order to delivery partner.*ORD-364-7103" /path/to/logs/*.log
```

**Expected Result:**
- Should see log with full payload including `external_ref: "ORD-364-7103"`

**If Missing:**
- Invoice might not have been generated
- Check invoice generation logs

### Step 2: Check if Push Succeeded

Search for:
```bash
grep "Successfully saved delivery_reference_id.*ORD-364-7103" /path/to/logs/*.log
```

**Expected Result:**
- Should see log with `delivery_reference_id` value

**If Missing, Check:**
```bash
grep "Delivery partner API failed.*ORD-364-7103" /path/to/logs/*.log
grep "Delivery partner API response structure unexpected.*ORD-364-7103" /path/to/logs/*.log
```

**Possible Issues:**
- API credentials missing
- API endpoint unreachable
- API returned error
- Response structure changed

### Step 3: Check if Webhook Was Received

Search for:
```bash
grep "Tazty Rider status.*ORD-364-7103" /path/to/logs/*.log
```

**Expected Result:**
- Should see webhook payload with order information

**If Missing:**
- Delivery partner might not have sent webhook
- Webhook endpoint might be down
- Check delivery partner API logs

### Step 4: Check if Assignment Data Was Saved

Search for:
```bash
grep "Saved agent_details.*ORD-364-7103" /path/to/logs/*.log
```

**Expected Result:**
- Should see log with agent_details JSON

**If Missing, Check:**
```bash
grep "Order with external_ref.*ORD-364-7103.*not found" /path/to/logs/*.log
grep "Invoice with delivery reference id.*not found.*ORD-364-7103" /path/to/logs/*.log
```

**Possible Issues:**
- Order lookup failed
- Invoice lookup failed
- Webhook processing failed

## Diagnostic Script

Run the diagnostic script:
```bash
./scripts/check-assignment-logs.sh ORD-364-7103
```

This will:
1. Show SQL queries to check database state
2. List log patterns to search for
3. Identify common issues
4. Provide grep commands for log analysis

## Log Locations

### Development
- Logs are printed to `console` (stdout/stderr)
- Check terminal output or process logs

### Production
- Check application logs (usually in `/var/log/` or container logs)
- Check PM2 logs if using PM2: `pm2 logs`
- Check Docker logs if using Docker: `docker logs <container-name>`
- Check systemd logs: `journalctl -u <service-name>`

## Common Log Patterns

### Successful Flow
```
[LOG] Pushing order to delivery partner: {"external_ref":"ORD-364-7103",...}
[LOG] Successfully saved delivery_reference_id 12345 for invoice 678, order ORD-364-7103
[LOG] Tazty Rider status : {"event":"rider.assigned","data":{...}}
[LOG] Delivery partner rider status Initiated
[LOG] Saved agent_details for invoice 678: {"name":"Thiru",...}
[LOG] Successfully updated rider assignment for order ORD-364-7103, invoice 678, status: agent-assigned
```

### Failed Push Flow
```
[LOG] Pushing order to delivery partner: {"external_ref":"ORD-364-7103",...}
[ERROR] Delivery partner API failed for order ORD-364-7103: 500 - {"error":"..."}
[ERROR] [GENERATE_INVOICE] Failed to push order ORD-364-7103 to delivery partner: ...
```

### Webhook Processing Failed
```
[LOG] Tazty Rider status : {"event":"rider.assigned","data":{...}}
[LOG] Delivery partner rider status Initiated
[WARN] Order ORD-364-7103 not found with order_through='tazty', trying without restriction
[ERROR] Order with external_ref ORD-364-7103 not found in database
```

## Next Steps

1. **Check Application Logs** using the patterns above
2. **Run Diagnostic Script** to get SQL queries
3. **Check Database** using the SQL queries
4. **Verify Delivery Partner API** is working
5. **Check Webhook Endpoint** is accessible

