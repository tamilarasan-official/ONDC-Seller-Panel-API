-- =====================================================
-- App Version Config Insert Queries
-- =====================================================
-- Use these queries to configure minimum app versions
-- and force update settings for Android and iOS platforms
-- =====================================================

-- =====================================================
-- Example 1: Android - Basic Configuration (No Force Update)
-- =====================================================
-- This allows apps with version >= 1.0.0 and version_code >= 1
-- Force update is disabled, so users can still login but will see update message
INSERT INTO app_version_config (
  platform,
  minimum_version,
  minimum_version_code,
  force_update,
  update_message,
  update_url,
  is_active
) VALUES (
  'android',
  '1.0.0',
  1,
  false,
  'A new version of the app is available. Please update for the latest features.',
  'https://play.google.com/store/apps/details?id=com.yourapp',
  true
);

-- =====================================================
-- Example 2: Android - Force Update (Critical Security Fix)
-- =====================================================
-- This blocks login for apps below version 1.2.3 (version_code 45)
-- Users MUST update before they can login
INSERT INTO app_version_config (
  platform,
  minimum_version,
  minimum_version_code,
  force_update,
  update_message,
  update_url,
  is_active
) VALUES (
  'android',
  '1.2.3',
  45,
  true,
  'Critical security update required. Please update your app to continue.',
  'https://play.google.com/store/apps/details?id=com.yourapp',
  true
);

-- =====================================================
-- Example 3: iOS - Basic Configuration (No Force Update)
-- =====================================================
INSERT INTO app_version_config (
  platform,
  minimum_version,
  minimum_version_code,
  force_update,
  update_message,
  update_url,
  is_active
) VALUES (
  'ios',
  '1.0.0',
  1,
  false,
  'A new version of the app is available. Please update for the latest features.',
  'https://apps.apple.com/app/id123456789',
  true
);

-- =====================================================
-- Example 4: iOS - Force Update (Critical Security Fix)
-- =====================================================
INSERT INTO app_version_config (
  platform,
  minimum_version,
  minimum_version_code,
  force_update,
  update_message,
  update_url,
  is_active
) VALUES (
  'ios',
  '1.2.3',
  45,
  true,
  'Critical security update required. Please update your app to continue.',
  'https://apps.apple.com/app/id123456789',
  true
);

-- =====================================================
-- Example 5: Update Existing Configuration
-- =====================================================
-- To update an existing configuration, first deactivate the old one
UPDATE app_version_config
SET is_active = false
WHERE platform = 'android' AND is_active = true;

-- Then insert the new configuration
INSERT INTO app_version_config (
  platform,
  minimum_version,
  minimum_version_code,
  force_update,
  update_message,
  update_url,
  is_active
) VALUES (
  'android',
  '2.0.0',
  100,
  true,
  'Major update available. Please update to version 2.0.0.',
  'https://play.google.com/store/apps/details?id=com.yourapp',
  true
);

-- =====================================================
-- Example 6: Disable Version Enforcement
-- =====================================================
-- To disable version checking for a platform, deactivate the config
UPDATE app_version_config
SET is_active = false
WHERE platform = 'android' AND is_active = true;

-- Or delete the configuration entirely
-- DELETE FROM app_version_config WHERE platform = 'android';

-- =====================================================
-- Query to Check Current Configurations
-- =====================================================
SELECT 
  id,
  platform,
  minimum_version,
  minimum_version_code,
  force_update,
  update_message,
  update_url,
  is_active,
  created_at,
  updated_at
FROM app_version_config
WHERE is_active = true
ORDER BY platform;

-- =====================================================
-- Query to Check All Configurations (Including Inactive)
-- =====================================================
SELECT 
  id,
  platform,
  minimum_version,
  minimum_version_code,
  force_update,
  update_message,
  update_url,
  is_active,
  created_at,
  updated_at
FROM app_version_config
ORDER BY platform, is_active DESC, created_at DESC;

-- =====================================================
-- Notes:
-- =====================================================
-- 1. Only ONE active configuration per platform is recommended
-- 2. If multiple active configs exist, the service will use the first one found
-- 3. minimum_version format: x.y.z (e.g., 1.2.3)
-- 4. minimum_version_code: Build number (integer, e.g., 45)
-- 5. force_update = true: Blocks login until user updates
-- 6. force_update = false: Allows login but shows update message
-- 7. If no active config exists, all versions are allowed (backward compatible)
-- =====================================================


