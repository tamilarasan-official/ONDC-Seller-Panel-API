import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  Logger,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';
import { ConfigService } from '@nestjs/config';
import { Request, Response } from 'express';

/**
 * Same behavior as ONDC-Buyer-API: set ENABLE_REQUEST_LOGGING=true to log each HTTP request/response.
 */
@Injectable()
export class LoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger(LoggingInterceptor.name);
  private readonly isEnabled: boolean;
  private readonly sensitiveFields = [
    'password',
    'token',
    'access_token',
    'refresh_token',
    'authorization',
    'api_key',
    'secret',
    'otp',
    'pin',
  ];

  constructor(private readonly configService: ConfigService) {
    this.isEnabled =
      this.configService.get<string>('ENABLE_REQUEST_LOGGING', 'false') ===
      'true';

    if (this.isEnabled) {
      this.logger.log('Request logging is ENABLED');
    } else {
      this.logger.log('Request logging is DISABLED');
    }
  }

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    if (!this.isEnabled) {
      return next.handle();
    }

    const request = context.switchToHttp().getRequest<Request>();
    const response = context.switchToHttp().getResponse<Response>();
    const { method, url, body, query, headers, ip } = request;
    const startTime = Date.now();
    const userAgent = headers['user-agent'] || 'unknown';

    const sanitizedBody = this.sanitizeData(body);
    const sanitizedQuery = this.sanitizeData(query);

    const requestLogParts = [
      `${method} ${url}`,
      Object.keys(sanitizedQuery).length > 0
        ? `Query: ${JSON.stringify(sanitizedQuery)}`
        : null,
      body && Object.keys(sanitizedBody).length > 0
        ? `Body: ${JSON.stringify(sanitizedBody)}`
        : null,
      `IP: ${ip}`,
      `User-Agent: ${userAgent}`,
    ]
      .filter((part) => part !== null)
      .join(' | ');

    this.logger.log(requestLogParts);

    return next.handle().pipe(
      tap({
        next: (data) => {
          if (response.headersSent || response.finished) {
            return;
          }

          const duration = Date.now() - startTime;
          const statusCode = response.statusCode;

          let responseData = '';
          if (data) {
            try {
              const dataStr =
                typeof data === 'object'
                  ? JSON.stringify(data)
                  : String(data);
              if (dataStr.length < 1000) {
                responseData = ` | Response: ${dataStr}`;
              } else {
                responseData = ` | Response: ${dataStr.substring(0, 200)}... (truncated)`;
              }
            } catch {
              responseData = ' | Response: [Unable to serialize]';
            }
          }

          this.logger.log(
            `${method} ${url} | Status: ${statusCode} | Duration: ${duration}ms${responseData}`,
          );
        },
        error: (error: any) => {
          if (response.headersSent || response.finished) {
            return;
          }

          const duration = Date.now() - startTime;
          const statusCode = error.status || response.statusCode || 500;

          this.logger.error(
            `${method} ${url} | Status: ${statusCode} | Duration: ${duration}ms | Error: ${error.message || 'Unknown error'}`,
            error.stack,
          );
        },
      }),
    );
  }

  private sanitizeData(data: any): any {
    if (!data || typeof data !== 'object') {
      return data;
    }

    if (Array.isArray(data)) {
      return data.map((item) => this.sanitizeData(item));
    }

    const sanitized: any = {};
    for (const [key, value] of Object.entries(data)) {
      const lowerKey = key.toLowerCase();
      const isSensitive = this.sensitiveFields.some((field) =>
        lowerKey.includes(field),
      );

      if (isSensitive) {
        sanitized[key] = '***REDACTED***';
      } else if (value && typeof value === 'object') {
        sanitized[key] = this.sanitizeData(value);
      } else {
        sanitized[key] = value;
      }
    }

    return sanitized;
  }
}
