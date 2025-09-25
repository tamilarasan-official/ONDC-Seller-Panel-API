import { Injectable, Logger } from '@nestjs/common';
import * as admin from 'firebase-admin';
import { FirebaseConfigService } from './firebase-config.service';

export interface NotificationPayload {
  title: string;
  body: string;
  icon?: string;
  clickAction?: string;
  data?: { [key: string]: string };
}

@Injectable()
export class FirebaseService {
  private readonly logger = new Logger(FirebaseService.name);
  private app: admin.app.App;

  constructor(private firebaseConfig: FirebaseConfigService) {
    this.initializeFirebase();
  }

  private initializeFirebase() {
    try {
      if (admin.apps.length === 0) {
        this.app = admin.initializeApp({
          credential: admin.credential.cert(
            this.firebaseConfig.firebaseConfig as admin.ServiceAccount,
          ),
        });
        this.logger.log('Firebase Admin initialized successfully');
      } else {
        this.app = admin.apps[0] as admin.app.App;
        this.logger.log('Firebase Admin already initialized');
      }
    } catch (error) {
      this.logger.error('Failed to initialize Firebase Admin', error);
    }
  }

  async sendNotificationToToken(
    token: string,
    payload: NotificationPayload,
  ): Promise<boolean> {
    try {
      const message = {
        token,
        notification: {
          title: payload.title,
          body: payload.body,
          icon: payload.icon || '/default-icon.png',
        },
        data: payload.data || {},
        webpush: {
          headers: {
            TTL: '300',
          },
          notification: {
            title: payload.title,
            body: payload.body,
            icon: payload.icon || '/default-icon.png',
            badge: '/badge-icon.png',
            clickAction: payload.clickAction || '/',
            requireInteraction: true,
          },
        },
      };

      const response = await admin.messaging().send(message);
      this.logger.log(`Notification sent successfully: ${response}`);
      return true;
    } catch (error) {
      this.logger.error('Failed to send notification:', error);
      return false;
    }
  }

  async sendNotificationToMultipleTokens(
    tokens: string[],
    payload: NotificationPayload,
  ): Promise<{ successCount: number; failureCount: number }> {
    try {
      if (tokens.length === 0) {
        return { successCount: 0, failureCount: 0 };
      }

      const message = {
        notification: {
          title: payload.title,
          body: payload.body,
          icon: payload.icon || '/default-icon.png',
        },
        data: payload.data || {},
        webpush: {
          notification: {
            title: payload.title,
            body: payload.body,
            icon: payload.icon || '/default-icon.png',
            clickAction: payload.clickAction || '/',
            requireInteraction: true,
          },
        },
        tokens,
      };

      const response = await admin.messaging().sendEachForMulticast(message);

      this.logger.log(
        `Notifications sent - Success: ${response.successCount}, Failed: ${response.failureCount}`,
      );

      // Log failed tokens for debugging
      if (response.failureCount > 0) {
        response.responses.forEach((resp, idx) => {
          if (!resp.success) {
            this.logger.warn(
              `Failed to send to token ${tokens[idx]}: ${resp.error?.message}`,
            );
          }
        });
      }

      return {
        successCount: response.successCount,
        failureCount: response.failureCount,
      };
    } catch (error) {
      this.logger.error('Failed to send bulk notifications:', error);
      return { successCount: 0, failureCount: tokens.length };
    }
  }

  async validateToken(token: string): Promise<boolean> {
    try {
      await admin.messaging().send(
        {
          token,
          data: { test: 'true' },
        },
        true, // dry run
      );
      return true;
    } catch (error) {
      this.logger.warn(`Invalid FCM token: ${token}`);
      return false;
    }
  }

  async subscribeToTopic(tokens: string[], topic: string): Promise<void> {
    try {
      await admin.messaging().subscribeToTopic(tokens, topic);
      this.logger.log(`Subscribed ${tokens.length} tokens to topic: ${topic}`);
    } catch (error) {
      this.logger.error(`Failed to subscribe to topic ${topic}:`, error);
    }
  }

  async sendNotificationToTopic(
    topic: string,
    payload: NotificationPayload,
  ): Promise<boolean> {
    try {
      const message = {
        topic,
        notification: {
          title: payload.title,
          body: payload.body,
          icon: payload.icon || '/default-icon.png',
        },
        data: payload.data || {},
        webpush: {
          notification: {
            title: payload.title,
            body: payload.body,
            icon: payload.icon || '/default-icon.png',
            clickAction: payload.clickAction || '/',
          },
        },
      };

      const response = await admin.messaging().send(message);
      this.logger.log(`Topic notification sent successfully: ${response}`);
      return true;
    } catch (error) {
      this.logger.error('Failed to send topic notification:', error);
      return false;
    }
  }
}
