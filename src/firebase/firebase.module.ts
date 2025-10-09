import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { FirebaseService } from './firebase.service';
import { FirebaseConfigService } from './firebase-config.service';

@Module({
  imports: [ConfigModule],
  providers: [FirebaseService, FirebaseConfigService],
  exports: [FirebaseService, FirebaseConfigService],
})
export class FirebaseModule {}
