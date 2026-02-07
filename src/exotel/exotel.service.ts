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
        error?.stack || error,
      );

      if ((error as AxiosError).isAxiosError) {
        const axiosError = error as AxiosError;
        const status = axiosError.response?.status || 500;
        const exotelResponse = axiosError.response?.data;

        let userMessage = 'Calling is temporarily unavailable. Please try again later.';
        let httpStatus = HttpStatus.BAD_GATEWAY;

        switch (status) {
          case 400:
            userMessage =
              'We couldn’t place the call. Please check the phone number and try again.';
            httpStatus = HttpStatus.BAD_REQUEST;
            break;

          case 401:
          case 403:
          case 404:
            userMessage =
              'Calling is temporarily unavailable. Something went wrong on our side. Please try again later.';
            httpStatus = HttpStatus.SERVICE_UNAVAILABLE;
            break;

          case 402:
            userMessage =
              'Calling is temporarily unavailable. Please contact support.';
            httpStatus = HttpStatus.PAYMENT_REQUIRED;
            break;

          case 500:
          default:
            userMessage =
              'We’re having trouble connecting the call. Please try again in a few minutes.';
            httpStatus = HttpStatus.BAD_GATEWAY;
            break;
        }

        throw new HttpException(
          {
            success: false,
            message: userMessage,
            orderId,
            exotel_status: status,
            exotel_error: exotelResponse,
          },
          httpStatus,
        );
      }

      throw new HttpException(
        {
          success: false,
          message:
            'We’re having trouble connecting the call. Please try again in a few minutes.',
          orderId,
        },
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

}