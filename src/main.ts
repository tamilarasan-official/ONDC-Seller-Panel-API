require('dotenv').config();

import { NestFactory, Reflector } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { ClassSerializerInterceptor, ValidationPipe, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import helmet from 'helmet';
import { JwtAuthGuard } from './auth/jwt-auth.guard';
import {
  describeAppRole,
  isAppRoleWorkerOnly,
  normalizeAppRole,
} from './shared/utils/app-role.util';
import { LoggingInterceptor } from './shared/logging.interceptor';

async function bootstrap() {
  const logger = new Logger('Bootstrap');
  
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    logger: ['log', 'error', 'warn', 'debug', 'verbose'],
  });
  const configService = app.get(ConfigService);
  app.useGlobalInterceptors(new LoggingInterceptor(configService));
  app.set('trust proxy', 1);
  app.use(helmet());
  app.useGlobalInterceptors(new ClassSerializerInterceptor(app.get(Reflector)));
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      transformOptions: {
        enableImplicitConversion: false,
      },
    }),
  );
  // app.useGlobalGuards(new JwtAuthGuard());

  const allowedOrigins = [
    'https://admindemo.valardigital.in',
    'https://adminuat.valardigital.in',
    'https://ondcstg.squadcube.in',
    'https://ondcbeta.squadcube.in',
    'https://ondcvalarbeta.squadcube.in',
    'https://ondcbeta.valardigital.in',
    'https://ondc.valardigital.in',
    'https://admin.valardigital.in',
    'https://seller.valardigital.in',
    'https://seller.tazty.in',
    'https://b2c.msmemart.com',
  ];

  if(process.env.NODE_ENV === 'local' || process.env.NODE_ENV === 'development' || process.env.NODE_ENV === 'staging') {
    allowedOrigins.push('http://localhost:3000');
    allowedOrigins.push('http://localhost:3001');
  }

  app.enableCors({
    origin: (origin, callback) => {
      if (!origin) {
        return callback(null, true);
      }
      if (allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      const msg = `The CORS policy for this site does not allow access from the specified Origin: ${origin}`;
      return callback(new Error(msg), false);
    },
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS',
    credentials: true,
  });

  const appRole = normalizeAppRole(process.env.APP_ROLE);
  if (isAppRoleWorkerOnly(appRole)) {
    await app.init();
    logger.log(
      `APP_ROLE=${appRole}: ${describeAppRole(appRole)}. HTTP not started.`,
    );
    logger.log(
      'Outbound sync BullMQ consumer runs unless OUTBOUND_SYNC_ENABLED=false.',
    );
    logger.log(`Environment: ${process.env.NODE_ENV || 'development'}`);
    return;
  }

  const port = process.env.PORT ?? 3000;
  await app.listen(port);

  logger.log(`Application is running on: http://localhost:${port}`);
  logger.log(
    `APP_ROLE=${appRole}: ${describeAppRole(appRole)}. Nest crons (settlements, store webhooks, state) are active.`,
  );
  logger.log(`Environment: ${process.env.NODE_ENV || 'development'}`);
}
bootstrap();
