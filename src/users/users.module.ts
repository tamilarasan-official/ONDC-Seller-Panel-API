import { Module } from '@nestjs/common';
import { UsersService } from './users.service';
import { UsersController } from './users.controller';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Store } from 'src/stores/entities/store.entity';
import { User } from './entities/user.entity';
import { Role } from 'src/roles/entities/role.entity';
import { UserStore } from './entities/user-store.entity';
import { MailService } from 'src/shared/mail.service';

@Module({
  imports: [TypeOrmModule.forFeature([Store, User, Role, UserStore])],
  controllers: [UsersController],
  providers: [UsersService, MailService],
  exports: [UsersService]
})
export class UsersModule {}
