import { Module, forwardRef } from '@nestjs/common';
import { UsersService } from './users.service';
import { UsersController } from './users.controller';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Store } from 'src/stores/entities/store.entity';
import { User } from './entities/user.entity';
import { UserLoginSession } from './entities/user-login-session.entity';
import { Role } from 'src/roles/entities/role.entity';
import { UserStore } from './entities/user-store.entity';
import { AccountDeletionRequest } from './entities/account-deletion-request.entity';
import { MailService } from 'src/shared/mail.service';
import { ConfigService } from '@nestjs/config';
import { OtpModule } from '../otp/otp.module';
import { AuthModule } from 'src/auth/auth.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Store,
      User,
      UserLoginSession,
      Role,
      UserStore,
      AccountDeletionRequest,
    ]),
    OtpModule,
    forwardRef(() => AuthModule),
  ],
  controllers: [UsersController],
  providers: [UsersService, MailService, ConfigService],
  exports: [UsersService, TypeOrmModule],
})
export class UsersModule {}
