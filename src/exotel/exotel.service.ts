import { Injectable } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';

@Injectable()
export class ExotelService {
  private readonly baseUrl: string;
  private readonly auth: string;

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
    console.log('orderId: ', orderId);
    const url = `${this.baseUrl}/Calls/connect`;

    const form = new URLSearchParams({
      From: from,
      To: to,
      CallerId: process.env.EXOTEL_CALLER_ID!,
      CallType: 'trans',
      Record: 'true',
      CustomField1: orderId,
    });

    const res = await firstValueFrom(
      this.http.post(url, form, { headers: this.headers() }),
    );

    return res.data;
  }
}
