import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';
import { StoreFcmToken } from './entities/store-fcm-token.entity';
import { StoreNotification } from './entities/store-notification.entity';
import { UserStoreNotificationStatus } from './entities/user-store-notification-status.entity';
import { UserFcmToken } from './entities/user-fcm-token.entity';
import { UserNotificationPreference } from './entities/user-notification-preference.entity';
import { FirebaseModule } from '../firebase/firebase.module';
import { User } from '../users/entities/user.entity';
import { Store } from '../stores/entities/store.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      StoreFcmToken,
      StoreNotification,
      UserStoreNotificationStatus,
      UserFcmToken,
      UserNotificationPreference,
      User,
      Store,
    ]),
    FirebaseModule,
  ],
  controllers: [NotificationsController],
  providers: [NotificationsService],
  exports: [NotificationsService],
})
export class NotificationsModule {}
