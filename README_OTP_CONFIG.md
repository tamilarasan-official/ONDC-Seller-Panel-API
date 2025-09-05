# OTP SMS Service Configuration

## Environment Variables

Add these new environment variables to your `.env` file:

```bash
# Airtel SMS Configuration
AIRTEL_CUSTOMER_ID=your_airtel_customer_id
AIRTEL_DLT_TEMPLATE_ID=your_dlt_template_id
AIRTEL_ENTITY_ID=your_entity_id
AIRTEL_USERNAME=your_airtel_username
AIRTEL_PASSWORD=your_airtel_password
AIRTEL_SOURCE_ADDRESS=ONDC
```

## API Endpoints

### Send OTP
```http
POST /otp/send
Content-Type: application/json

{
  "phone_number": "+919876543210",
  "purpose": "registration"
}
```

### Verify OTP
```http
POST /otp/verify
Content-Type: application/json

{
  "phone_number": "+919876543210",
  "otp": "1234",
  "purpose": "registration"
}
```

## Database Migration

Run the migration to create the OTP table:

```bash
npm run migration:run
```

## Testing

Test the OTP endpoints using the provided requests above. In development mode, the OTP will be returned in the response for testing purposes.

## Integration

The OTP service can be used in registration flow:

```typescript
// Check if phone is verified before registration
const isVerified = await this.otpService.isPhoneVerified(
  phone_number, 
  OtpPurpose.REGISTRATION
);
```
