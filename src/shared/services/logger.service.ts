import { Injectable, LoggerService, LogLevel } from '@nestjs/common';

@Injectable()
export class AppLoggerService implements LoggerService {
  private readonly logger = new AppLoggerService();

  log(message: any, context?: string) {
    console.log(`[${new Date().toISOString()}] [LOG] ${context ? `[${context}] ` : ''}${message}`);
  }

  error(message: any, trace?: string, context?: string) {
    console.error(`[${new Date().toISOString()}] [ERROR] ${context ? `[${context}] ` : ''}${message}${trace ? `\n${trace}` : ''}`);
  }

  warn(message: any, context?: string) {
    console.warn(`[${new Date().toISOString()}] [WARN] ${context ? `[${context}] ` : ''}${message}`);
  }

  debug(message: any, context?: string) {
    if (process.env.NODE_ENV === 'development') {
      console.debug(`[${new Date().toISOString()}] [DEBUG] ${context ? `[${context}] ` : ''}${message}`);
    }
  }

  verbose(message: any, context?: string) {
    if (process.env.NODE_ENV === 'development') {
      console.log(`[${new Date().toISOString()}] [VERBOSE] ${context ? `[${context}] ` : ''}${message}`);
    }
  }

  fatal(message: any, trace?: string, context?: string) {
    console.error(`[${new Date().toISOString()}] [FATAL] ${context ? `[${context}] ` : ''}${message}${trace ? `\n${trace}` : ''}`);
  }

  setLogLevels(levels: LogLevel[]) {
    // Implementation for log level filtering if needed
  }
}
