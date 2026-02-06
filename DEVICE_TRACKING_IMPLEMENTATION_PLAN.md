# Device Identification & App Version Tracking Implementation Plan

## Overview
Implement device identification and mobile app version tracking for the login with OTP API (`/auth/login/otp`) to distinguish between web and mobile app users, and track mobile app versions for analytics and support purposes. **This implementation uses Option 1: Header-based approach** where mobile apps send device and version information via custom HTTP headers. Additionally, **force update functionality** is included to enforce minimum app versions for security and compatibility.

---

## 1. Requirements Analysis

### 1.1 What Needs to be Identified
- **Device Type**: Web, Android, iOS, or Unknown
- **Device ID**: Unique device identifier (for mobile apps)
- **App Version**: Version name (e.g., "1.2.3") - for mobile apps only
- **Version Code**: Build number (e.g., 45) - for mobile apps only
- **User Agent**: Browser/device information (for web)
- **Platform Details**: OS version, device model (optional but useful)

### 1.2 Use Cases
1. **Analytics**: Track which devices/platforms users are using
2. **Support**: Identify app version when users report issues
3. **Feature Flags**: Enable/disable features based on app version
4. **Security**: Track login devices for security monitoring
5. **Compatibility**: Force app updates for critical security fixes
6. **Force Update**: Block outdated app versions from logging in, requiring users to update
7. **Version Enforcement**: Enforce minimum app versions per platform (Android/iOS)

---

## 2. Database Schema Design

### 2.1 Create `user_login_session` Table
Store login session information with device and app details.

**Fields:**
```sql
- id (SERIAL PRIMARY KEY)
- user_id (INTEGER, FK to users.id, CASCADE DELETE)
- device_type (VARCHAR 20) - 'web', 'android', 'ios', 'unknown'
- device_id (VARCHAR 255, NULLABLE) - Unique device identifier
- app_version (VARCHAR 50, NULLABLE) - Version name (e.g., "1.2.3")
- version_code (INTEGER, NULLABLE) - Build number (e.g., 45)
- user_agent (TEXT, NULLABLE) - Full user agent string
- platform (VARCHAR 100, NULLABLE) - OS/platform info
- ip_address (VARCHAR 45, NULLABLE) - IPv4 or IPv6
- is_active (BOOLEAN DEFAULT true) - Current active session
- last_active_at (TIMESTAMP) - Last activity timestamp
- created_at (TIMESTAMP)
- updated_at (TIMESTAMP)
```

**Indexes:**
- `idx_user_login_session_user_id` on `user_id`
- `idx_user_login_session_device` on `user_id, device_id, device_type`
- `idx_user_login_session_active` on `user_id, is_active`

### 2.2 Create `app_version_config` Table
Store minimum required app versions for force update functionality.

**Fields:**
```sql
- id (SERIAL PRIMARY KEY)
- platform (VARCHAR 20) - 'android' or 'ios'
- minimum_version (VARCHAR 50) - Minimum version name (e.g., "1.2.3")
- minimum_version_code (INTEGER) - Minimum build number (e.g., 45)
- force_update (BOOLEAN DEFAULT false) - Whether to force update
- update_message (TEXT, NULLABLE) - Message to show to users
- update_url (VARCHAR 255, NULLABLE) - App store URL for update
- is_active (BOOLEAN DEFAULT true) - Whether this config is active
- created_at (TIMESTAMP)
- updated_at (TIMESTAMP)
```

**Indexes:**
- `idx_app_version_config_platform` on `platform, is_active`
- Unique constraint on `platform, is_active` (only one active config per platform)

**Note**: This table allows dynamic configuration of minimum versions without code deployment.

---

## 3. Implementation Steps

### 3.1 Step 1: Create Entity & Migration
**File**: `src/users/entities/user-login-session.entity.ts`
- Define TypeORM entity for `user_login_session` table
- Include all fields with proper decorators
- Add relations to User entity

**File**: `src/migrations/[timestamp]-CreateUserLoginSessionTable.ts`
- Create migration to add the table
- Add indexes
- Set up foreign key constraints

### 3.2 Step 2: Create App Version Config Entity & Migration
**File**: `src/config/entities/app-version-config.entity.ts`
- Define TypeORM entity for `app_version_config` table
- Include all fields with proper decorators

**File**: `src/migrations/[timestamp]-CreateAppVersionConfigTable.ts`
- Create migration to add the table
- Add indexes and unique constraints

### 3.3 Step 3: Create App Version Service
**File**: `src/config/app-version.service.ts`
- Service to manage app version configurations
- Methods to check if app version meets minimum requirements
- Compare version strings and version codes
- Return force update information

**Methods:**
```typescript
- getMinimumVersion(platform: 'android' | 'ios'): Promise<AppVersionConfig | null>
- checkVersionCompliance(
    platform: string,
    appVersion: string,
    versionCode: number
  ): Promise<{ isCompliant: boolean, requiresUpdate: boolean, config: AppVersionConfig | null }>
- compareVersions(version1: string, version2: string): number // -1, 0, 1
- parseVersion(version: string): { major, minor, patch }
```

### 3.4 Step 4: Update DTO (No Changes Needed)
**File**: `src/auth/dto/login.dto.ts`
- **No changes to DTO** - All device info comes from headers, not body
- Keep DTO simple with only OTP-related fields

### 3.5 Step 5: Create Service for Device Detection
**File**: `src/auth/device-detection.service.ts`
- Parse User-Agent header to detect device type (web vs mobile)
- Extract device info from custom headers (X-Device-Type, X-Device-ID, etc.)
- Extract browser/OS information
- Validate mobile app version format
- Provide utility methods for device identification

**Methods:**
```typescript
- extractDeviceInfoFromHeaders(req: any): DeviceInfo
- detectDeviceType(userAgent: string, deviceTypeFromHeader?: string): string
- parseUserAgent(userAgent: string): { browser, os, platform }
- validateAppVersion(version: string): boolean
- normalizeDeviceId(deviceId: string, deviceType: string): string
```

**DeviceInfo Interface:**
```typescript
interface DeviceInfo {
  device_type: 'web' | 'android' | 'ios' | 'unknown';
  device_id?: string;
  app_version?: string;
  version_code?: number;
  platform?: string;
  user_agent: string;
}
```

### 3.6 Step 6: Update Auth Service
**File**: `src/auth/auth.service.ts`
- Inject `UserLoginSessionRepository`
- Inject `DeviceDetectionService`
- Inject `AppVersionService`
- Update `loginWithOtp` method to:
  1. Extract device info from request headers (Option 1: Headers only)
  2. Detect device type (from header or User-Agent)
  3. For mobile apps: Validate app version/version code from headers
  4. **Check version compliance and force update requirements**
  5. **Return force update response if version is outdated**
  6. Create/update login session record (only if version is compliant)
  7. Deactivate old sessions for same device (optional)

**Changes:**
```typescript
async loginWithOtp(
  loginWithOtpDto: LoginWithOtpDto, 
  orgCode: string,
  req?: any // Request object for headers
)
```

**Force Update Flow:**
```typescript
// After OTP verification and user validation
if (deviceInfo.device_type === 'android' || deviceInfo.device_type === 'ios') {
  // Check version compliance
  const versionCheck = await this.appVersionService.checkVersionCompliance(
    deviceInfo.device_type,
    deviceInfo.app_version,
    deviceInfo.version_code
  );
  
  if (!versionCheck.isCompliant || versionCheck.requiresUpdate) {
    // Return force update response
    return new ResponseDto(
      false,
      'App update required',
      426, // 426 Upgrade Required
      {
        requires_update: true,
        force_update: versionCheck.config?.force_update || false,
        message: versionCheck.config?.update_message || 'Please update your app to continue',
        update_url: versionCheck.config?.update_url,
        current_version: deviceInfo.app_version,
        current_version_code: deviceInfo.version_code,
        minimum_version: versionCheck.config?.minimum_version,
        minimum_version_code: versionCheck.config?.minimum_version_code,
      }
    );
  }
}
```

### 3.7 Step 7: Update Auth Controller
**File**: `src/auth/auth.controller.ts`
- Pass `req` object to `authService.loginWithOtp`
- Headers are automatically available in `req.headers`

**Changes:**
```typescript
@Post('login/otp')
loginWithOtp(
  @Body() dto: LoginWithOtpDto,
  @Req() req
) {
  const orgCode = req.headers['org-code'];
  return this.authService.loginWithOtp(dto, orgCode, req);
}
```

### 3.8 Step 8: Update Modules
**Update**: `src/users/users.module.ts`
- Add `UserLoginSession` entity to TypeORM imports
- Export repository if needed

**Update**: `src/config/config.module.ts` (create if doesn't exist)
- Add `AppVersionConfig` entity to TypeORM imports
- Export `AppVersionService`

**Update**: `src/auth/auth.module.ts`
- Import `ConfigModule` (or create if needed)
- Add `DeviceDetectionService` to providers
- Add `AppVersionService` to providers

---

## 4. Data Flow

### 4.1 Web Client Flow
```
1. Web app calls POST /auth/login/otp
2. Request includes User-Agent header automatically
3. Backend detects device_type = 'web' from User-Agent
4. Creates login session with:
   - device_type: 'web'
   - user_agent: <from header>
   - app_version: null
   - version_code: null
```

### 4.2 Mobile App Flow (Option 1: Headers Only)
```
1. Mobile app calls POST /auth/login/otp
2. Request includes custom headers (REQUIRED for mobile):
   - X-Device-Type: 'android' or 'ios' (REQUIRED)
   - X-Device-ID: <unique device ID> (OPTIONAL but recommended)
   - X-App-Version: '1.2.3' (REQUIRED for mobile)
   - X-Version-Code: 45 (REQUIRED for mobile)
   - X-Platform: 'Android 13' or 'iOS 17.0' (OPTIONAL)
3. Backend extracts device info from headers
4. Backend validates mobile app version format
5. Backend checks version compliance against app_version_config table
6. If version is outdated:
   - Return 426 (Upgrade Required) with force update details
   - Block login, user must update app
7. If version is compliant:
   - Create login session with all device/app info
   - Return access token as normal
```

---

## 5. API Contract

### 5.1 Request Headers (Mobile App - REQUIRED)
**Option 1: Header-based approach (Selected)**

For mobile apps, the following headers are **REQUIRED**:

```
X-Device-Type: android | ios                    (REQUIRED for mobile)
X-App-Version: <version-name>                   (REQUIRED for mobile, e.g., "1.2.3")
X-Version-Code: <build-number>                 (REQUIRED for mobile, e.g., 45)
X-Device-ID: <unique-device-identifier>         (OPTIONAL but recommended)
X-Platform: <platform-info>                    (OPTIONAL, e.g., "Android 13", "iOS 17.0")
```

**Note**: If `X-Device-Type` is missing and User-Agent indicates mobile, backend will attempt to detect from User-Agent, but version headers are still required.

### 5.2 Request Body (No Changes)
Request body remains unchanged - only OTP-related fields:

```json
{
  "phone_number": "9876543210",
  "otp": "123456"
}
```

**All device information comes from headers, not body.**

### 5.3 Response - Success (200)
Normal login response (unchanged):

```json
{
  "success": true,
  "message": "Authenticated successfully",
  "status": 200,
  "data": {
    "access_token": "...",
    "refresh_token": "..."
  }
}
```

### 5.4 Response - Force Update Required (426)
When app version is outdated:

```json
{
  "success": false,
  "message": "App update required",
  "status": 426,
  "data": {
    "requires_update": true,
    "force_update": true,
    "message": "A critical security update is available. Please update your app to continue.",
    "update_url": "https://play.google.com/store/apps/details?id=com.yourapp",
    "current_version": "1.1.0",
    "current_version_code": 30,
    "minimum_version": "1.2.3",
    "minimum_version_code": 45
  }
}
```

**HTTP Status Codes:**
- `200`: Login successful
- `400`: Invalid OTP or validation error
- `426`: Upgrade Required (app version outdated)
- `401`: Authentication failed

---

## 6. Validation Rules

### 6.1 Header-Based Validation (Option 1)
- **Mobile App Detection**: Check `X-Device-Type` header first, fallback to User-Agent
- **Required Headers for Mobile**:
  - `X-Device-Type`: Must be 'android' or 'ios'
  - `X-App-Version`: Required, must match pattern `^\d+\.\d+\.\d+$` (e.g., "1.2.3")
  - `X-Version-Code`: Required, must be positive integer
- **Optional Headers for Mobile**:
  - `X-Device-ID`: Recommended for better tracking
  - `X-Platform`: Optional platform info

### 6.2 Web Detection
- If `X-Device-Type` header is missing or 'web':
  - Detect from User-Agent header
  - Set `device_type = 'web'`
  - Ignore any mobile app headers (`X-App-Version`, `X-Version-Code`)
  - Store User-Agent for analytics
  - No version check required

### 6.3 Mobile App Validation
- If `X-Device-Type` is 'android' or 'ios':
  - **REQUIRED**: `X-App-Version` header must be present and valid format
  - **REQUIRED**: `X-Version-Code` header must be present and positive integer
  - If missing: Return error 400: "App version and version code are required for mobile apps"
  - If invalid format: Return error 400: "Invalid app version format. Expected format: x.y.z"

### 6.4 Version Compliance Check
- After validating version format:
  1. Query `app_version_config` table for active config for the platform
  2. If no config exists: Allow login (no enforcement)
  3. If config exists:
     - Compare `app_version` with `minimum_version` (semantic version comparison)
     - Compare `version_code` with `minimum_version_code` (numeric comparison)
     - If both checks pass: Allow login
     - If either check fails: Return 426 with force update details

### 6.5 Version Comparison Logic
```typescript
// Semantic version comparison (e.g., "1.2.3" vs "1.3.0")
compareVersions(version1: string, version2: string): number
// Returns: -1 (v1 < v2), 0 (v1 === v2), 1 (v1 > v2)

// Version code comparison (simple numeric)
versionCode1 >= minimum_version_code
```

**Compliance Check:**
- App version must be >= minimum_version (semantic versioning)
- Version code must be >= minimum_version_code (build number)
- Both conditions must be true for compliance

---

## 7. Security Considerations

### 7.1 Device ID Handling
- **Android**: Use `Settings.Secure.ANDROID_ID` or Firebase Installation ID
- **iOS**: Use `identifierForVendor` or Firebase Installation ID
- Store hashed device IDs if privacy is a concern (optional)

### 7.2 Version Validation & Force Update
- Validate version format to prevent injection
- **Force update enforcement**: Block outdated versions from logging in
- Log version mismatches for security monitoring
- **Dynamic configuration**: Update minimum versions via database without code deployment
- **Graceful degradation**: If no config exists, allow all versions (backward compatible)
- **Admin control**: Admins can enable/disable force update per platform

### 7.3 Session Management
- Optionally limit active sessions per user
- Implement session expiry
- Track suspicious login patterns (different devices, versions)

---

## 8. Testing Requirements

### 8.1 Unit Tests
- Device detection service tests
- DTO validation tests
- Auth service login session creation tests

### 8.2 Integration Tests
- Web login flow (User-Agent detection)
- Android app login flow (with headers/body)
- iOS app login flow (with headers/body)
- Missing version info validation
- Invalid version format validation

### 8.3 Test Cases
1. ✅ Web login with User-Agent (no mobile headers)
2. ✅ Android login with all required headers
3. ✅ iOS login with all required headers
4. ✅ Mobile login without version headers (should fail 400)
5. ✅ Invalid version format (should fail 400)
6. ✅ Missing device_type detection from User-Agent
7. ✅ **Version compliance - app version outdated (should return 426)**
8. ✅ **Version compliance - version code outdated (should return 426)**
9. ✅ **Version compliance - both versions compliant (should allow login)**
10. ✅ **Force update enabled - blocks login with update message**
11. ✅ **Force update disabled - allows login but warns**
12. ✅ **No version config - allows all versions (backward compatible)**
13. ✅ **Version comparison - semantic versioning works correctly**
14. ✅ **Multiple active sessions - deactivates old sessions**

---

## 9. Migration Strategy

### 9.1 Backward Compatibility
- All new fields are optional
- Existing web clients continue to work without changes
- Mobile clients need to update to send version info

### 9.2 Rollout Plan
1. **Phase 1**: Deploy backend changes
   - Headers are optional initially (backward compatible)
   - No force update enforcement (no config in database)
   - Web clients continue to work unchanged
   
2. **Phase 2**: Update mobile apps to send version headers
   - Mobile apps add required headers in new release
   - Backend starts collecting version data
   - No enforcement yet
   
3. **Phase 3**: Enable version tracking (after mobile apps updated)
   - Make headers required for mobile apps (return 400 if missing)
   - Start enforcing minimum versions via database config
   - Monitor version adoption rates
   
4. **Phase 4**: Force update enforcement (when needed)
   - Add minimum version config to database
   - Set `force_update = true` for critical security updates
   - Users with old versions will be blocked until they update

---

## 10. Force Update Functionality (Included)

### 10.1 Version Enforcement (IMPLEMENTED)
- ✅ Minimum version check via database configuration
- ✅ Force update for critical security issues
- ✅ Dynamic configuration (no code deployment needed)
- ✅ Per-platform enforcement (Android/iOS separately)
- ✅ Custom update messages and app store URLs

### 10.2 Admin Configuration
**Database Management:**
```sql
-- Enable force update for Android
INSERT INTO app_version_config (platform, minimum_version, minimum_version_code, force_update, update_message, update_url, is_active)
VALUES ('android', '1.2.3', 45, true, 'Critical security update required', 'https://play.google.com/store/apps/details?id=com.yourapp', true);

-- Enable force update for iOS
INSERT INTO app_version_config (platform, minimum_version, minimum_version_code, force_update, update_message, update_url, is_active)
VALUES ('ios', '1.2.3', 45, true, 'Critical security update required', 'https://apps.apple.com/app/id123456789', true);
```

**Admin API (Future Enhancement):**
- CRUD endpoints for managing version configs
- Enable/disable force update per platform
- View version adoption statistics

### 10.3 Version Comparison Algorithm
- **Semantic Versioning**: Compare "1.2.3" format versions correctly
- **Version Code**: Numeric comparison for build numbers
- **Both Checks**: Both version and version_code must pass

### 10.4 Future Enhancements

### 10.4.1 Analytics Dashboard
- Device distribution charts
- App version adoption rates
- Login trends by platform
- Force update impact metrics

### 10.4.2 Session Management
- View active sessions
- Revoke sessions
- Multi-device login limits

### 10.4.3 Advanced Features
- Version-based feature flags
- Gradual rollout (percentage-based enforcement)
- A/B testing by version

---

## 11. Files to Create/Modify

### New Files
1. `src/users/entities/user-login-session.entity.ts`
2. `src/migrations/[timestamp]-CreateUserLoginSessionTable.ts`
3. `src/config/entities/app-version-config.entity.ts`
4. `src/migrations/[timestamp]-CreateAppVersionConfigTable.ts`
5. `src/config/app-version.service.ts`
6. `src/config/app-version.module.ts` (or update existing config module)
7. `src/auth/device-detection.service.ts`
8. `src/auth/device-detection.module.ts` (if needed)

### Modified Files
1. `src/auth/dto/login.dto.ts` - **No changes** (headers only, not body)
2. `src/auth/auth.service.ts` - Add session creation + version check logic
3. `src/auth/auth.controller.ts` - Pass request object (already has @Req())
4. `src/users/users.module.ts` - Add UserLoginSession entity/repository
5. `src/config/config.module.ts` - Add AppVersionConfig entity and AppVersionService
6. `src/auth/auth.module.ts` - Add DeviceDetectionService and AppVersionService

---

## 12. Implementation Checklist

### Database & Entities
- [ ] Create `UserLoginSession` entity
- [ ] Create migration for `user_login_session` table
- [ ] Create `AppVersionConfig` entity
- [ ] Create migration for `app_version_config` table
- [ ] Add seed data for initial version configs (optional)

### Services
- [ ] Create `DeviceDetectionService` with header extraction
- [ ] Create `AppVersionService` with version comparison logic
- [ ] Implement semantic version comparison algorithm
- [ ] Implement version compliance check method

### Auth Service Updates
- [ ] Update `AuthService.loginWithOtp` to extract headers
- [ ] Add version compliance check before login
- [ ] Add force update response (426 status)
- [ ] Add login session creation (after successful login)
- [ ] Add session deactivation logic

### Controller & Modules
- [ ] Verify `AuthController` passes `req` object (already done)
- [ ] Update `AuthModule` to import services
- [ ] Update `ConfigModule` (or create) for AppVersionService
- [ ] Update `UsersModule` for UserLoginSession

### Testing
- [ ] Write unit tests for DeviceDetectionService
- [ ] Write unit tests for AppVersionService
- [ ] Write unit tests for version comparison
- [ ] Write integration tests for web login
- [ ] Write integration tests for mobile login (compliant version)
- [ ] Write integration tests for force update (outdated version)
- [ ] Test with web client (no headers)
- [ ] Test with mobile app (Android) - compliant version
- [ ] Test with mobile app (iOS) - compliant version
- [ ] Test with mobile app - outdated version (should return 426)
- [ ] Test with mobile app - missing headers (should return 400)

### Documentation & Deployment
- [ ] Update API documentation with header requirements
- [ ] Document force update response format
- [ ] Create admin guide for version config management
- [ ] Deploy to staging
- [ ] Verify data collection in staging
- [ ] Test force update functionality in staging
- [ ] Deploy to production
- [ ] Monitor version adoption metrics

---

## 13. Example Implementation Snippets

### 13.1 DTO Update (No Changes - Headers Only)
**Option 1 uses headers, so DTO remains unchanged:**

```typescript
export class LoginWithOtpDto {
  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsString()
  phone_number?: string;

  @IsString()
  @IsNotEmpty()
  otp: string;
  
  // No device/app fields - all come from headers
}
```

### 13.2 Device Detection Service (Header-Based)
```typescript
interface DeviceInfo {
  device_type: 'web' | 'android' | 'ios' | 'unknown';
  device_id?: string;
  app_version?: string;
  version_code?: number;
  platform?: string;
  user_agent: string;
}

@Injectable()
export class DeviceDetectionService {
  extractDeviceInfoFromHeaders(req: any): DeviceInfo {
    const userAgent = req?.get('User-Agent') || '';
    const deviceTypeHeader = req?.get('X-Device-Type')?.toLowerCase();
    
    // Detect device type from header or User-Agent
    const device_type = this.detectDeviceType(userAgent, deviceTypeHeader);
    
    const deviceInfo: DeviceInfo = {
      device_type,
      user_agent: userAgent,
    };
    
    // Extract mobile app info from headers (only if mobile)
    if (device_type === 'android' || device_type === 'ios') {
      deviceInfo.device_id = req?.get('X-Device-ID');
      deviceInfo.app_version = req?.get('X-App-Version');
      deviceInfo.version_code = req?.get('X-Version-Code') 
        ? parseInt(req.get('X-Version-Code'), 10) 
        : undefined;
      deviceInfo.platform = req?.get('X-Platform');
    }
    
    return deviceInfo;
  }
  
  detectDeviceType(userAgent: string, deviceTypeFromHeader?: string): string {
    if (deviceTypeFromHeader && ['android', 'ios'].includes(deviceTypeFromHeader)) {
      return deviceTypeFromHeader;
    }
    
    if (!userAgent) return 'unknown';
    
    const ua = userAgent.toLowerCase();
    if (ua.includes('android')) return 'android';
    if (ua.includes('iphone') || ua.includes('ipad') || ua.includes('ipod')) return 'ios';
    if (ua.includes('mozilla') || ua.includes('chrome') || ua.includes('safari')) return 'web';
    
    return 'unknown';
  }
  
  validateAppVersion(version: string): boolean {
    return /^\d+\.\d+\.\d+$/.test(version);
  }
}
```

### 13.3 App Version Service
```typescript
@Injectable()
export class AppVersionService {
  constructor(
    @InjectRepository(AppVersionConfig)
    private readonly versionConfigRepository: Repository<AppVersionConfig>,
  ) {}
  
  async getMinimumVersion(platform: 'android' | 'ios'): Promise<AppVersionConfig | null> {
    return this.versionConfigRepository.findOne({
      where: { platform, is_active: true },
    });
  }
  
  async checkVersionCompliance(
    platform: string,
    appVersion: string,
    versionCode: number,
  ): Promise<{
    isCompliant: boolean;
    requiresUpdate: boolean;
    config: AppVersionConfig | null;
  }> {
    const config = await this.getMinimumVersion(platform as 'android' | 'ios');
    
    // No config = no enforcement (backward compatible)
    if (!config) {
      return { isCompliant: true, requiresUpdate: false, config: null };
    }
    
    // Compare versions
    const versionCompliant = this.compareVersions(appVersion, config.minimum_version) >= 0;
    const codeCompliant = versionCode >= config.minimum_version_code;
    const isCompliant = versionCompliant && codeCompliant;
    
    return {
      isCompliant,
      requiresUpdate: !isCompliant || config.force_update,
      config,
    };
  }
  
  compareVersions(version1: string, version2: string): number {
    const v1 = this.parseVersion(version1);
    const v2 = this.parseVersion(version2);
    
    if (v1.major !== v2.major) return v1.major - v2.major;
    if (v1.minor !== v2.minor) return v1.minor - v2.minor;
    return v1.patch - v2.patch;
  }
  
  private parseVersion(version: string): { major: number; minor: number; patch: number } {
    const parts = version.split('.').map(Number);
    return {
      major: parts[0] || 0,
      minor: parts[1] || 0,
      patch: parts[2] || 0,
    };
  }
}
```

### 13.4 Auth Service Update (With Force Update)
```typescript
async loginWithOtp(loginWithOtpDto: LoginWithOtpDto, orgCode: string, req?: any) {
  // ... existing OTP verification ...
  
  // Extract device info from headers (Option 1)
  const deviceInfo = this.deviceDetectionService.extractDeviceInfoFromHeaders(req);
  
  // Validate mobile app headers
  if (deviceInfo.device_type === 'android' || deviceInfo.device_type === 'ios') {
    if (!deviceInfo.app_version || !deviceInfo.version_code) {
      throw new ResponseDto(
        false,
        'App version and version code are required for mobile apps. Please include X-App-Version and X-Version-Code headers.',
        400
      );
    }
    
    // Validate version format
    if (!this.deviceDetectionService.validateAppVersion(deviceInfo.app_version)) {
      throw new ResponseDto(
        false,
        'Invalid app version format. Expected format: x.y.z (e.g., 1.2.3)',
        400
      );
    }
    
    // Check version compliance and force update
    const versionCheck = await this.appVersionService.checkVersionCompliance(
      deviceInfo.device_type,
      deviceInfo.app_version,
      deviceInfo.version_code,
    );
    
    if (!versionCheck.isCompliant || versionCheck.requiresUpdate) {
      return new ResponseDto(
        false,
        'App update required',
        426, // 426 Upgrade Required
        {
          requires_update: true,
          force_update: versionCheck.config?.force_update || false,
          message: versionCheck.config?.update_message || 'Please update your app to continue',
          update_url: versionCheck.config?.update_url,
          current_version: deviceInfo.app_version,
          current_version_code: deviceInfo.version_code,
          minimum_version: versionCheck.config?.minimum_version,
          minimum_version_code: versionCheck.config?.minimum_version_code,
        }
      );
    }
  }
  
  // ... existing user validation ...
  
  // Create login session (only if version is compliant)
  const loginSession = this.loginSessionRepository.create({
    user: { id: user.id },
    device_type: deviceInfo.device_type,
    device_id: deviceInfo.device_id,
    app_version: deviceInfo.app_version,
    version_code: deviceInfo.version_code,
    user_agent: deviceInfo.user_agent,
    platform: deviceInfo.platform,
    ip_address: req?.ip || req?.connection?.remoteAddress,
    is_active: true,
    last_active_at: new Date(),
  });
  
  await this.loginSessionRepository.save(loginSession);
  
  // ... rest of login logic (return tokens) ...
}
```

---

## 14. Questions to Address

1. **Should we track every login or only active sessions?**
   - Recommendation: Track every login, mark most recent as active

2. **Should we limit active sessions per user?**
   - Recommendation: Yes, limit to 5-10 active sessions, deactivate oldest

3. **Should device_id be required for mobile?**
   - Recommendation: Optional but recommended for better tracking

4. **Should we hash device IDs for privacy?**
   - Recommendation: Not initially, but consider for GDPR compliance

5. **How long should we retain login session data?**
   - Recommendation: 90 days for active, 30 days for inactive

6. **Should we enforce minimum app version?**
   - ✅ **IMPLEMENTED**: Force update functionality is included in this plan
   - Dynamic configuration via database
   - Can be enabled/disabled per platform
   - Backward compatible (no config = no enforcement)

---

## 15. Dependencies

### 15.1 New Packages (Optional)
- `ua-parser-js` - Better User-Agent parsing (optional, can use simple regex)

### 15.2 No Breaking Changes
- All changes are backward compatible
- Existing clients continue to work

---

## Summary

This implementation will:
1. ✅ Identify device type (web/mobile) using **Option 1: Header-based approach**
2. ✅ Track mobile app version and version code from HTTP headers
3. ✅ Store login sessions with device information
4. ✅ **Force update functionality** - Block outdated app versions
5. ✅ **Dynamic version configuration** - Manage via database without code deployment
6. ✅ **Semantic version comparison** - Proper version checking algorithm
7. ✅ Maintain backward compatibility (web clients unchanged)
8. ✅ Enable analytics and support features

### Key Features
- **Header-based**: Mobile apps send device info via custom HTTP headers
- **Force Update**: Enforce minimum app versions per platform
- **Dynamic Config**: Update minimum versions via database
- **Backward Compatible**: Web clients work without changes
- **Security**: Block outdated versions for security fixes

**Estimated Implementation Time**: 6-8 hours
**Testing Time**: 3-4 hours
**Total**: 9-12 hours

### Implementation Approach: Option 1 (Selected)
- ✅ All device info from HTTP headers (not request body)
- ✅ Cleaner API design (RESTful)
- ✅ Easier to implement in mobile apps
- ✅ No DTO changes needed

