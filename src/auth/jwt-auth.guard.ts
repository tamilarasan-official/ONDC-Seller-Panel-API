import { Injectable, CanActivate, ExecutionContext, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { Request } from 'express';
import { verifyAccessToken } from '../shared/utils/jwt';
import { ResponseDto } from 'src/shared/response.dto';
import { DeviceDetectionService } from './device-detection.service';
import { AppVersionService } from '../config/app-version.service';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  private readonly logger = new Logger(JwtAuthGuard.name);

  constructor(
    private readonly deviceDetectionService: DeviceDetectionService,
    private readonly appVersionService: AppVersionService,
  ) { }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();

    const orgCode = request.headers['org-code'] || '';

    if (orgCode === '') {
      const responseData = new ResponseDto(
        false,
        'Organization code is required. Please include org-code header.',
        400,
      );
      throw new HttpException(responseData, HttpStatus.BAD_REQUEST);
    }

    // Version check for tazty organization (runs for all routes, including open ones)
    if (orgCode === 'tazty') {
      const deviceInfo = this.deviceDetectionService.extractDeviceInfoFromHeaders(request);

      // Allow web devices - skip version check
      if (deviceInfo?.device_type === 'web') {
        // Web devices are allowed, continue without version check
      }
      // For non-web devices (android/ios/unknown), restrict and check version compliance
      else if (deviceInfo?.device_type === 'android' || deviceInfo?.device_type === 'ios') {
        // If mobile device type detected, version headers are required
        if (!deviceInfo.app_version || !deviceInfo.version_code) {
          const responseData = new ResponseDto(
            false,
            'App version and version code are required for mobile apps. Please include X-App-Version and X-Version-Code headers.',
            400,
          );
          throw new HttpException(responseData, HttpStatus.BAD_REQUEST);
        }

        // Validate version format
        if (!this.deviceDetectionService.validateAppVersion(deviceInfo.app_version)) {
          const responseData = new ResponseDto(
            false,
            'Invalid app version format. Expected format: x.y.z (e.g., 1.2.3)',
            400,
          );
          throw new HttpException(responseData, HttpStatus.BAD_REQUEST);
        }

        // Check version compliance and force update
        const versionCheck = await this.appVersionService.checkVersionCompliance(
          deviceInfo.device_type,
          deviceInfo.app_version,
          deviceInfo.version_code,
        );

        if (versionCheck.requiresUpdate) {
          const responseData = new ResponseDto(
            false,
            'App update required',
            426, // 426 Upgrade Required
            {
              requires_update: true,
              force_update: versionCheck.config?.force_update || false,
              message:
                versionCheck.config?.update_message ||
                'Please update your app to continue',
              update_url: versionCheck.config?.update_url,
              current_version: deviceInfo.app_version,
              current_version_code: deviceInfo.version_code,
              minimum_version: versionCheck.config?.minimum_version,
              minimum_version_code: versionCheck.config?.minimum_version_code,
            },
          );
          throw new HttpException(responseData, 426);
        }
      }
      // For unknown or other device types, restrict access
      else {
        const versionCheck = await this.appVersionService.getAllActiveConfigs();
        if (versionCheck.length > 0) {
          const responseData = new ResponseDto(
            false,
            'App update required',
            426, // 426 Upgrade Required
            {
              requires_update: true,
              force_update: versionCheck[0].force_update || false,
              message: versionCheck[0].update_message || 'Please update your app to continue',
              update_url: versionCheck[0].update_url,
              current_version: deviceInfo.app_version,
              current_version_code: deviceInfo.version_code,
              minimum_version: versionCheck[0].minimum_version,
              minimum_version_code: versionCheck[0].minimum_version_code,
            },
          );
          throw new HttpException(responseData, 426);
        }
      }
    }

    // Check if route is open (no authentication required)
    const openRoutes = [
      /^\/auth(\/|$)/,
      /^\/otp(\/|$)/,
      /^\/public(\/|$)/,
      { method: 'POST', pattern: /^\/stores\/registration(\/|$)/ },
      { method: 'GET', pattern: /^\/category(\/|$)/ },
      { method: 'GET', pattern: /^\/locations\/states(\/|$)/ },
      { method: 'GET', pattern: /^\/locations\/cities(\/|$)/ },
      { method: 'GET', pattern: /^\/locations\/pincodes(\/|$)/ },
      { method: 'POST', pattern: /^\/orders$/ },
      { method: 'POST', pattern: /^\/orders\/return(\/|$)/ },
      { method: 'POST', pattern: /^\/ondc\/stores(\/|$)/ },
      { method: 'POST', pattern: /^\/ondc\/products(\/|$)/ },
      { method: 'GET', pattern: /^\/invoices\/[^/]+\/packing-label(\/|$)/ },
      { method: 'POST', pattern: /^\/users\/.*user-register/ },
      { method: 'GET', pattern: /^\/maps\/token(\/|$)/ },
      { method: 'GET', pattern: /^\/maps\/search(\/|$)/ },
      { method: 'POST', pattern: /^\/ondc\/delivery_charges(\/|$)/ },
      { method: 'GET', pattern: /^\/ondc\/transactions(\/|$)/ },
      { method: 'POST', pattern: /^\/users\/request-account-deletion(\/|$)/ },
      { method: 'POST', pattern: /^\/orders\/webhook\/delivery-partner\/status(\/|$)/ },
      { method: 'POST', pattern: /^\/orders\/webhook\/delivery-partner\/rider-status(\/|$)/ },
      { method: 'POST', pattern: /^\/orders\/webhook\/delivery-partner\/location-status(\/|$)/ },
      { method: 'POST', pattern: /^\/shprkt-orders\/webhook\/delivery-tracking(\/|$)/ },
      { method: 'GET', pattern: /^\/shiprocket\/serviceability(\/|$)/ },
      { method: 'GET', pattern: /^\/ondc\/order-details(\/|$)/ },
      { method: 'POST', pattern: /^\/reviews(\/|$)/ },
      { method: 'POST', pattern: /^\/ondc\/sync-store-to-buyer(\/|$)/ },
      { method: 'POST', pattern: /^\/orders\/cancel-by-order(\/|$)/ },
      { method: 'POST', pattern: /^\/stores\/zone-based(\/|$)/ },
    ];

    if (
      openRoutes.some((route) => {
        if (route instanceof RegExp) {
          return route.test(request.path);
        }
        if (
          typeof route === 'object' &&
          route.method &&
          route.pattern instanceof RegExp
        ) {
          return (
            request.method === route.method && route.pattern.test(request.path)
          );
        }
        return false;
      })
    ) {
      return true;
    }

    // For protected routes, check authentication
    if (!orgCode) {
      console.warn(`401 Unauthorized | ${request.method} ${request.path} | Reason: Missing org-code header`);
      const responseData = new ResponseDto(false, 'Missing Header - Organization code required', 401);
      throw new HttpException(responseData, HttpStatus.UNAUTHORIZED);
    }

    const authHeader = request.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    if (!token) {
      console.warn(`401 Unauthorized | ${request.method} ${request.path} | OrgCode: ${orgCode} | Reason: No token provided`);
      const responseData = new ResponseDto(false, 'Authentication token required', 401);
      throw new HttpException(responseData, HttpStatus.UNAUTHORIZED);
    }

    try {
      const user = verifyAccessToken(token);
      (request as any).user = user;
      return true;
    } catch {
      console.warn(`401 Unauthorized | ${request.method} ${request.path} | OrgCode: ${orgCode} | Reason: Token expired or invalid`);
      const responseData = new ResponseDto(false, 'Provided token expired or invalid', 401);
      throw new HttpException(responseData, HttpStatus.UNAUTHORIZED);
    }
  }
}
