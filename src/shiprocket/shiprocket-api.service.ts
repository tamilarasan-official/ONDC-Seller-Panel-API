import { HttpException, HttpStatus, Injectable, Logger } from '@nestjs/common';
import axios, { AxiosInstance, AxiosError } from 'axios';
import { ConfigService } from '@nestjs/config';
import { ShiprocketAuthService } from './shiprocket-auth.service';
import type { ShiprocketErrorResponse } from './interfaces/shiprocket-api.interface';

@Injectable()
export class ShiprocketApiService {
  private readonly logger = new Logger(ShiprocketApiService.name);
  private readonly baseUrl: string;

  constructor(
    private readonly configService: ConfigService,
    private readonly authService: ShiprocketAuthService,
  ) {
    this.baseUrl = this.configService.get<string>(
      'SHIPROCKET_BASE_URL',
      'https://apiv2.shiprocket.in/v1/external',
    ).replace(/\/$/, '');
  }

  /**
   * GET request with Bearer token. Retries once on 401 after refreshing token.
   */
  async get<T>(path: string, params?: Record<string, string | number | undefined>): Promise<T> {
    return this.request<T>('GET', path, undefined, params);
  }

  /**
   * POST request with Bearer token. Retries once on 401 after refreshing token.
   */
  async post<T>(path: string, body?: unknown): Promise<T> {
    return this.request<T>('POST', path, body);
  }

  private async request<T>(
    method: 'GET' | 'POST',
    path: string,
    body?: unknown,
    params?: Record<string, string | number | undefined>,
  ): Promise<T> {
    const url = path.startsWith('http') ? path : `${this.baseUrl}/${path.replace(/^\//, '')}`;
    const token = await this.authService.getToken();

    const makeRequest = async (authToken: string) => {
      const axiosInstance: AxiosInstance = axios.create({
        timeout: 30000,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
      });
      if (method === 'GET') {
        return axiosInstance.get<T>(url, { params });
      }
      return axiosInstance.post<T>(url, body ?? {}, { params });
    };

    try {
      const response = await makeRequest(token);
      return response.data;
    } catch (err) {
      const axiosError = err as AxiosError<ShiprocketErrorResponse>;
      if (axiosError.response?.status === 401) {
        this.logger.warn('Shiprocket 401: refreshing token and retrying');
        const newToken = await this.authService.refreshToken();
        const retryResponse = await makeRequest(newToken);
        return retryResponse.data;
      }
      this.throwMappedError(axiosError);
    }
  }

  private throwMappedError(err: AxiosError<ShiprocketErrorResponse>): never {
    const httpStatus = err.response?.status ?? 500;
    const data = err.response?.data as ShiprocketErrorResponse | undefined;
    const message = data?.message || err.message || 'Shiprocket API request failed';
    this.logger.error(`Shiprocket API error: ${httpStatus} - ${message}`, data);

    const shiprocketStatus = data?.status_code ?? httpStatus;
    const responseBody = {
      message,
      errors: data?.errors ?? undefined,
      status_code: shiprocketStatus,
    };

    const statusCode = httpStatus >= 400 && httpStatus < 600 ? httpStatus : 400;
    throw new HttpException(responseBody, statusCode);
  }
  
}
