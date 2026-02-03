import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom, throwError, timer } from 'rxjs';
import { catchError, timeout, retryWhen, mergeMap } from 'rxjs/operators';

export interface AirtelSmsRequest {
  customerId: string;
  destinationAddress: string[]; // Changed from string to string[]
  dltTemplateId: string;
  entityId: string;
  message: string;
  messageType: 'PROMOTIONAL' | 'TRANSACTIONAL' | 'SERVICE_IMPLICIT' | 'SERVICE_EXPLICIT';
  sourceAddress: string;
  urlShortenerParams?: {
    campaignId: string;
    campaignName: string;
    campaignType: string;
    hitsAllowed: number;
    isEnabled: string;
    isUniqueUrl: string;
    metaData: object;
    shortCode: string;
    systemMetaData: object;
    validity: number;
  };
}

export interface AirtelSmsResponse {
  status: string;
  message: string;
  messageRequestId?: string;
  incorrectNum?: string[];
  errorCode?: string;
  errorDescription?: string;
}

export enum MessageType {
  PROMOTIONAL = 'PROMOTIONAL',
  TRANSACTIONAL = 'TRANSACTIONAL',
  SERVICE_IMPLICIT = 'SERVICE_IMPLICIT',
  SERVICE_EXPLICIT = 'SERVICE_EXPLICIT',
}
@Injectable()
export class AirtelSmsProvider {
  private readonly logger = new Logger(AirtelSmsProvider.name);
  private readonly baseUrl = 'https://iqsms.airtel.in/api/v1';

  constructor(
    private readonly httpService: HttpService,
    private readonly configService: ConfigService,
  ) {}

  async sendSms(
    phoneNumber: string,
    message: string,
    messageType: MessageType,
    header:string,
    templateId: string,
  ): Promise<AirtelSmsResponse> {
    try {
      const cleanPhoneNumber = this.cleanPhoneNumber(phoneNumber);

      // Prepare Airtel SMS request
      const customerId = this.configService.get<string>('AIRTEL_CUSTOMER_ID');
      const entityId = this.configService.get<string>('AIRTEL_ENTITY_ID');
     
      
      if (!customerId || !templateId || !entityId) {
        throw new BadRequestException(
          'Missing required Airtel SMS configuration',
        );
      }

      const requestBody: AirtelSmsRequest = {
        customerId: customerId,
        destinationAddress: [cleanPhoneNumber], // Changed to array
        dltTemplateId: templateId,
        entityId: entityId,
        message: message,
        messageType: messageType || 'SERVICE_IMPLICIT',
        sourceAddress: header,
      };

      this.logger.log(`Sending SMS to ${cleanPhoneNumber} via Airtel API`);

      // Make API call to Airtel with Basic Auth (username/password)
      const username = this.configService.get<string>('AIRTEL_USERNAME');
      const password = this.configService.get<string>('AIRTEL_PASSWORD');

      if (!username || !password) {
        throw new BadRequestException('Missing Airtel username or password');
      }

      const basicAuth = Buffer.from(`${username}:${password}`).toString(
        'base64',
      );

      // Get timeout from config, default to 30 seconds (30000ms)
      const smsTimeout = this.configService.get<number>('SMS_API_TIMEOUT_MS', 30000);
      console.log('smsTimeout: ', smsTimeout);
      const maxRetries = this.configService.get<number>('SMS_API_MAX_RETRIES', 2);
      console.log('maxRetries: ', maxRetries);

      const response = await firstValueFrom(
        this.httpService
          .post(`${this.baseUrl}/send-prepaid-sms`, requestBody, {
            headers: {
              'Content-Type': 'application/json',
              'Accept': 'application/json',
              Authorization: `Basic ${basicAuth}`,
            },
            timeout: smsTimeout,
          })
          .pipe(
            timeout(smsTimeout),
            retryWhen((errors) => {
              let retryCount = 0;
              return errors.pipe(
                mergeMap((error) => {
                  // Only retry on timeout or network errors, not on 4xx/5xx responses
                  const isTimeoutError =
                    error.code === 'ECONNABORTED' ||
                    error.message?.includes('Timeout') ||
                    error.name === 'TimeoutError' ||
                    error.message?.includes('timeout');

                  if (isTimeoutError && retryCount < maxRetries) {
                    retryCount++;
                    const delayMs = 1000 * retryCount; // Exponential backoff: 1s, 2s
                    this.logger.warn(
                      `SMS API timeout/network error, retrying (${retryCount}/${maxRetries}) after ${delayMs}ms`,
                    );
                    return timer(delayMs);
                  }
                  // Don't retry on other errors or if max retries reached
                  return throwError(() => error);
                }),
              );
            }),
            catchError((error) => {
              this.logger.error(
                'Airtel SMS API error:',
                error.response?.data || error.message,
              );
              
              // Provide better error messages based on error type
              const isTimeoutError =
                error.code === 'ECONNABORTED' ||
                error.message?.includes('Timeout') ||
                error.name === 'TimeoutError' ||
                error.message?.includes('timeout');

              if (isTimeoutError) {
                throw new BadRequestException(
                  `SMS sending failed: Request timeout after ${smsTimeout}ms. The Airtel API is taking too long to respond.`,
                );
              }
              
              if (error.response?.data) {
                throw new BadRequestException(
                  `SMS sending failed: ${error.response.data.message || error.response.data.errorDescription || 'Unknown error'}`,
                );
              }
              
              throw new BadRequestException(
                `SMS sending failed: ${error.message || 'Unknown error'}`,
              );
            }),
          ),
      );

      const responseData: AirtelSmsResponse = response.data;
      console.log('responseData: ', responseData);

      this.logger.log('SMS sent successfully via Airtel', {
        phoneNumber: cleanPhoneNumber,
        messageId: responseData.messageRequestId,
        status: responseData.status,
      });

      return responseData;
    } catch (error) {
      this.logger.error(`Failed to send SMS via Airtel: ${error.message}`);
      throw error;
    }
  }

  private cleanPhoneNumber(phoneNumber: string): string {
    // Remove all non-numeric characters
    let cleaned = phoneNumber.replace(/\D/g, '');

    // Remove country code if present and return only 10-digit number
    if (cleaned.startsWith('91') && cleaned.length === 12) {
      // Remove the '91' country code
      return cleaned.substring(2);
    } else if (cleaned.length === 10 && /^[6-9]/.test(cleaned)) {
      // Already 10 digits, return as is
      return cleaned;
    }

    throw new BadRequestException(
      `Invalid Indian mobile number: ${phoneNumber}`,
    );
  }

  validateConfig(): boolean {
    const requiredFields = [
      'AIRTEL_CUSTOMER_ID',
      'AIRTEL_DLT_TEMPLATE_ID',
      'AIRTEL_ENTITY_ID',
      'AIRTEL_USERNAME',
      'AIRTEL_PASSWORD',
      'AIRTEL_SOURCE_ADDRESS',
    ];

    const missingFields = requiredFields.filter(
      (field) => !this.configService.get<string>(field),
    );

    if (missingFields.length > 0) {
      this.logger.error(
        `Missing Airtel SMS configuration: ${missingFields.join(', ')}`,
      );
      return false;
    }

    return true;
  }
}
