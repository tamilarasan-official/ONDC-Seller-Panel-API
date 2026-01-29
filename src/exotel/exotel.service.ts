import { HttpException, HttpStatus, Logger, Injectable } from '@nestjs/common';
import { AxiosError } from 'axios';

import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';

@Injectable()
export class ExotelService {
  private readonly baseUrl: string;
  private readonly auth: string;
  private readonly logger = new Logger(ExotelService.name);

  constructor(private http: HttpService) {
    const sid = process.env.EXOTEL_SID;
    const key = process.env.EXOTEL_API_KEY;
    const token = process.env.EXOTEL_API_TOKEN;
    const sub = process.env.EXOTEL_SUBDOMAIN;

    this.baseUrl = `https://${sub}/v1/Accounts/${sid}`;
    this.auth = Buffer.from(`${key}:${token}`).toString('base64');
  }

  private headers() {
    return {
      Authorization: `Basic ${this.auth}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    };
  }

  async makeCall(from: string, to: string, orderId: string) {
    const url = `${this.baseUrl}/Calls/connect`;

    const form = new URLSearchParams({
      From: from,
      To: to,
      CallerId: process.env.EXOTEL_CALLER_ID!,
      CallType: 'trans',
      Record: 'true',
      CustomField1: orderId,
    });

    try {
      const res = await firstValueFrom(
        this.http.post(url, form, {
          headers: this.headers(),
          timeout: 15000,
        }),
      );

      return {
        success: true,
        data: res.data,
      };

    } catch (error) {
      this.logger.error(
        `❌ Exotel call failed (orderId: ${orderId})`,
        error.stack,
      );

      if ((error as AxiosError).isAxiosError) {
        const axiosError = error as AxiosError;

        const status = axiosError.response?.status || 500;
        const exotelResponse = axiosError.response?.data;

        /**
         * Typical Exotel error responses:
         * 400 → Invalid request / number format
         * 401 → Auth failed
         * 402 → Insufficient balance
         * 403 → Caller ID not allowed
         * 404 → API path issue
         * 5xx → Exotel internal issue
         */

        throw new HttpException(
          {
            success: false,
            message: 'Exotel call failed',
            orderId,
            exotel_status: status,
            exotel_error: exotelResponse, // XML error comes here
          },
          status === 401
            ? HttpStatus.UNAUTHORIZED
            : status === 400
              ? HttpStatus.BAD_REQUEST
              : status === 402
                ? HttpStatus.PAYMENT_REQUIRED
                : HttpStatus.BAD_GATEWAY,
        );
      }

      throw new HttpException(
        {
          success: false,
          message: 'Unknown error while calling Exotel',
          orderId,
        },
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

}