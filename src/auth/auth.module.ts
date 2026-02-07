import { Module, forwardRef, Global } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from 'src/users/entities/user.entity';
import { UserLoginSession } from 'src/users/entities/user-login-session.entity';
import { UsersModule } from 'src/users/users.module';
import { MailService } from 'src/shared/mail.service';
import { OtpService } from 'src/otp/otp.service';
import { OtpModule } from 'src/otp/otp.module';
import { DeviceDetectionService } from './device-detection.service';
import { AppVersionModule } from 'src/config/app-version.module';
import { JwtAuthGuard } from './jwt-auth.guard';

@Global()
@Module({
  imports: [
    TypeOrmModule.forFeature([User, UserLoginSession]),
    forwardRef(() => UsersModule),
    OtpModule,
    AppVersionModule,
  ],
  controllers: [AuthController],
  providers: [AuthService, MailService, DeviceDetectionService, JwtAuthGuard],
  exports: [AuthService, JwtAuthGuard, DeviceDetectionService],
})
export class AuthModule { }
