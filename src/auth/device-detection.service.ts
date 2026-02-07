import { Injectable } from '@nestjs/common';

export interface DeviceInfo {
    device_type: 'web' | 'android' | 'ios' | 'unknown';
    device_id?: string;
    app_version?: string;
    version_code?: number;
    platform?: string;
    user_agent: string;
}

@Injectable()
export class DeviceDetectionService {
    /**
     * Extract device information from HTTP headers
     * Option 1: Header-based approach
     */
    extractDeviceInfoFromHeaders(req: any): DeviceInfo {
        const userAgent = req?.get?.('User-Agent') || req?.headers?.['user-agent'] || '';
        const deviceTypeHeader = req?.get?.('X-Device-Type') || req?.headers?.['x-device-type'];
        const normalizedDeviceType = deviceTypeHeader?.toLowerCase();

        // Detect device type from header or User-Agent
        const device_type = this.detectDeviceType(userAgent, normalizedDeviceType);

        const deviceInfo: DeviceInfo = {
            device_type,
            user_agent: userAgent,
        };

        // Extract mobile app info from headers (only if mobile)
        if (device_type === 'android' || device_type === 'ios') {
            deviceInfo.device_id =
                req?.get?.('X-Device-ID') || req?.headers?.['x-device-id'];
            deviceInfo.app_version =
                req?.get?.('X-App-Version') || req?.headers?.['x-app-version'];
            const versionCodeHeader =
                req?.get?.('X-Version-Code') || req?.headers?.['x-version-code'];
            deviceInfo.version_code = versionCodeHeader
                ? parseInt(versionCodeHeader, 10)
                : undefined;
            deviceInfo.platform =
                req?.get?.('X-Platform') || req?.headers?.['x-platform'];
        }

        return deviceInfo;
    }

    /**
     * Detect device type from User-Agent or header
     */
    detectDeviceType(
        userAgent: string,
        deviceTypeFromHeader?: string,
    ): 'web' | 'android' | 'ios' | 'unknown' {
        // If header explicitly specifies device type, use it
        if (deviceTypeFromHeader && ['android', 'ios', 'web'].includes(deviceTypeFromHeader)) {
            return deviceTypeFromHeader as 'android' | 'ios' | 'web';
        }

        if (!userAgent) return 'unknown';

        const ua = userAgent.toLowerCase();

        // Check for Android
        if (ua.includes('android')) {
            return 'android';
        }

        // Check for iOS devices
        if (ua.includes('iphone') || ua.includes('ipad') || ua.includes('ipod')) {
            return 'ios';
        }

        // Check for web browsers
        if (
            ua.includes('mozilla') ||
            ua.includes('chrome') ||
            ua.includes('safari') ||
            ua.includes('firefox') ||
            ua.includes('edge')
        ) {
            return 'web';
        }

        return 'unknown';
    }

    /**
     * Validate app version format (x.y.z)
     */
    validateAppVersion(version: string): boolean {
        if (!version) return false;
        return /^\d+\.\d+\.\d+$/.test(version);
    }

    /**
     * Normalize device ID (optional, for future use)
     */
    normalizeDeviceId(deviceId: string, deviceType: string): string {
        if (!deviceId) return deviceId;
        // Could add hashing or normalization logic here if needed
        return deviceId.trim();
    }
}

