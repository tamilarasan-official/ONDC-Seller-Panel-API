import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { HttpModule } from '@nestjs/axios';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { OtpController } from './otp.controller';
import { OtpService } from './otp.service';
import { AirtelSmsProvider } from './providers/airtel-sms.provider';
import { OtpVerification } from './entities/otp-verification.entity';
import { User } from 'src/users/entities/user.entity';
import { MailService } from 'src/shared/mail.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([OtpVerification]),
    TypeOrmModule.forFeature([User]),
    HttpModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        timeout: configService.get<number>('SMS_API_TIMEOUT_MS', 30000), // Default 30 seconds
        maxRedirects: 5,
      }),
    }),
    ConfigModule,
  ],
  controllers: [OtpController],
  providers: [OtpService, AirtelSmsProvider, MailService],
  exports: [OtpService],
})
export class OtpModule {}
