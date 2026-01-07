require('dotenv').config();

import { NestFactory, Reflector } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { ClassSerializerInterceptor, ValidationPipe, Logger } from '@nestjs/common';
import helmet from 'helmet';
import { JwtAuthGuard } from './auth/jwt-auth.guard';

async function bootstrap() {
  const logger = new Logger('Bootstrap');
  
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    logger: ['log', 'error', 'warn', 'debug', 'verbose'],
  });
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
  app.useGlobalGuards(new JwtAuthGuard());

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
  ];

  if(process.env.NODE_ENV === 'local' || process.env.NODE_ENV === 'development' || process.env.NODE_ENV === 'staging') {
    allowedOrigins.push('http://localhost:3000');
    // allowedOrigins.push('http://localhost:3001');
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

  const port = process.env.PORT ?? 3000;
  await app.listen(port);
  
  logger.log(`Application is running on: http://localhost:${port}`);
  logger.log(`Environment: ${process.env.NODE_ENV || 'development'}`);
}
bootstrap();
