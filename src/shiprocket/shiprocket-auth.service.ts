import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import type { ShiprocketAuthResponse } from './interfaces/shiprocket-api.interface';

@Injectable()
export class ShiprocketAuthService {
  private readonly logger = new Logger(ShiprocketAuthService.name);
  private cachedToken: string | null = null;
  private tokenExpiresAt: number = 0;

  constructor(private readonly configService: ConfigService) {}

  /**
   * Get valid Bearer token. Uses cache and refreshes if expired.
   * Token from Shiprocket is valid for 10 days; we refresh at 9 days to be safe.
   */
  async getToken(): Promise<string> {
    const ttlSeconds = this.configService.get<number>('SHIPROCKET_TOKEN_TTL_SECONDS', 777600); // 9 days
    const now = Math.floor(Date.now() / 1000);
    if (this.cachedToken && this.tokenExpiresAt > now) {
      return this.cachedToken;
    }
    return this.loginAndCache(ttlSeconds);
  }

  /**
   * Force refresh token (e.g. after 401).
   */
  async refreshToken(): Promise<string> {
    this.cachedToken = null;
    this.tokenExpiresAt = 0;
    return this.getToken();
  }

  private async loginAndCache(ttlSeconds: number): Promise<string> {
    const baseUrl = this.configService.get<string>(
      'SHIPROCKET_BASE_URL',
      'https://apiv2.shiprocket.in/v1/external',
    );
    const email = this.configService.get<string>('SHIPROCKET_EMAIL');
    const password = this.configService.get<string>('SHIPROCKET_PASSWORD');

    if (!email || !password) {
      throw new Error(
        'SHIPROCKET_EMAIL and SHIPROCKET_PASSWORD must be set for Shiprocket integration',
      );
    }

    const url = `${baseUrl.replace(/\/$/, '')}/auth/login`;
    this.logger.log('Shiprocket: fetching new token');

    const response = await axios.post<ShiprocketAuthResponse>(
      url,
      { email, password },
      { headers: { 'Content-Type': 'application/json' }, timeout: 15000 },
    );

    const data = response.data;
    if (!data?.token) {
      throw new Error('Shiprocket auth response missing token');
    }

    this.cachedToken = data.token;
    this.tokenExpiresAt = Math.floor(Date.now() / 1000) + ttlSeconds;
    this.logger.log('Shiprocket: token cached successfully');
    return this.cachedToken;
  }
}
