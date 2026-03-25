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
        },
        data: payload.data || {},
        // APNS configuration for iOS React Native apps
        apns: {
          headers: {
            'apns-priority': '10', // High priority - wake app from killed state
          },
          payload: {
            aps: {
              'content-available': 1, // Wake app from killed state
              sound: (payload?.data?.status === 'pending') ? 'notification.wav' : 'default', // Custom sound file
              badge: 1,
              alert: {
                title: payload.title,
                body: payload.body,
              },
            },
          },
        },
        // Android configuration
        android: {
          priority: 'high' as const, // High priority - wake app from killed state
          notification: {
             sound: (payload?.data?.status === 'pending') ? 'notification' : 'default', // Custom sound file,
            channelId: (payload?.data?.status === 'pending') ? 'heads-up' : 'default', // Custom sound file,
            // clickAction: payload.clickAction || 'FLUTTER_NOTIFICATION_CLICK',
          },
        },
        webpush: {
          headers: {
            TTL: '300',
            Urgency: 'high', // High priority for web
          },
          notification: {
            title: payload.title,
            body: payload.body,
            icon: payload.icon || '/default-icon.png',
            badge: '/badge-icon.png',
            click_action: payload.clickAction || '/',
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
  ): Promise<{ successCount: number; failureCount: number; invalidTokens?: string[] }> {
    try {
      if (tokens.length === 0) {
        return { successCount: 0, failureCount: 0, invalidTokens: [] };
      }

      const message = {
        notification: {
          title: payload.title,
          body: payload.body,
        },
        data: payload.data || {},
        // APNS configuration for iOS React Native apps
        apns: {
          headers: {
            'apns-priority': '10', // High priority - wake app from killed state
          },
          payload: {
            aps: {
              'content-available': 1, // Wake app from killed state
              sound: (payload?.data?.status === 'pending') ? 'notification.wav' : 'default', // Custom sound file
              badge: 1,
              alert: {
                title: payload.title,
                body: payload.body,
              },
            },
          },
        },
        // Android configuration
        android: {
          priority: 'high' as const, // High priority - wake app from killed state
          notification: {
            sound: (payload?.data?.status === 'pending') ? 'notification' : 'default', // Custom sound file
            channelId: (payload?.data?.status === 'pending') ? 'heads-up' : 'default', // Custom sound file,
            // clickAction: payload.clickAction || 'FLUTTER_NOTIFICATION_CLICK',
          },
        },
        // Web push configuration
        webpush: {
          headers: {
            TTL: '300',
            Urgency: 'high', // High priority for web
          },
          notification: {
            title: payload.title,
            body: payload.body,
            icon: payload.icon || '/default-icon.png',
            click_action: payload.clickAction || '/',
            requireInteraction: true,
          },
        },
        tokens,
      };

      const response = await admin.messaging().sendEachForMulticast(message);

      const invalidTokens: string[] = [];

      // Identify invalid tokens for cleanup
      if (response.failureCount > 0) {
        response.responses.forEach((resp, idx) => {
          if (!resp.success) {
            const errorCode = resp.error?.code;
            const token = tokens[idx];

            // Check for truly invalid token error codes only.
            // Do not treat generic invalid-argument as an invalid token, because
            // payload/schema issues can also return invalid-argument and would
            // incorrectly deactivate valid tokens.
            if (
              errorCode === 'messaging/invalid-registration-token' ||
              errorCode === 'messaging/registration-token-not-registered'
            ) {
              invalidTokens.push(token);
              this.logger.warn(
                `Invalid FCM token detected: ${token} - ${resp.error?.message}`,
              );
            } else {
              this.logger.warn(
                `Failed to send to token ${token}: ${resp.error?.message}`,
              );
            }
          }
        });
      }

      this.logger.log(
        `Notifications sent - Success: ${response.successCount}, Failed: ${response.failureCount}, Invalid tokens: ${invalidTokens.length}`,
      );

      return {
        successCount: response.successCount,
        failureCount: response.failureCount,
        invalidTokens,
      };
    } catch (error) {
      this.logger.error('Failed to send bulk notifications:', error);
      return { successCount: 0, failureCount: tokens.length, invalidTokens: [] };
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
        },
        data: payload.data || {},
        // APNS configuration for iOS React Native apps
        apns: {
          headers: {
            'apns-priority': '10', // High priority - wake app from killed state
          },
          payload: {
            aps: {
              'content-available': 1, // Wake app from killed state
              sound: (payload?.data?.status === 'pending') ? 'notification.wav' : 'default', // Custom sound file
              badge: 1,
              alert: {
                title: payload.title,
                body: payload.body,
              },
            },
          },
        },
        // Android configuration
        android: {
          priority: 'high' as const, // High priority - wake app from killed state
          notification: {
            sound: (payload?.data?.status === 'pending') ? 'notification' : 'default', // Custom sound file,
            channelId: (payload?.data?.status === 'pending') ? 'heads-up' : 'default', // Custom sound file,
            // clickAction: payload.clickAction || 'FLUTTER_NOTIFICATION_CLICK',
          },
        },
        webpush: {
          headers: {
            TTL: '300',
            Urgency: 'high', // High priority for web
          },
          notification: {
            title: payload.title,
            body: payload.body,
            icon: payload.icon || '/default-icon.png',
            click_action: payload.clickAction || '/',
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
