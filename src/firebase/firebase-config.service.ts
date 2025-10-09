import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class FirebaseConfigService {
  constructor(private configService: ConfigService) {}

  get firebaseConfig() {
    return {
      type: 'service_account',
      project_id: this.configService.get('FIREBASE_PROJECT_ID'),
      private_key_id: this.configService.get('FIREBASE_PRIVATE_KEY_ID'),
      private_key: this.configService
        .get('FIREBASE_PRIVATE_KEY')
        ?.replace(/\\n/g, '\n'),
      client_email: this.configService.get('FIREBASE_CLIENT_EMAIL'),
      client_id: this.configService.get('FIREBASE_CLIENT_ID'),
      auth_uri: 'https://accounts.google.com/o/oauth2/auth',
      token_uri: 'https://oauth2.googleapis.com/token',
      auth_provider_x509_cert_url:
        'https://www.googleapis.com/oauth2/v1/certs',
      client_x509_cert_url: this.configService.get('FIREBASE_CLIENT_CERT_URL'),
    };
  }

  get webConfig() {
    return {
      apiKey: this.configService.get('FIREBASE_WEB_API_KEY'),
      authDomain: this.configService.get('FIREBASE_AUTH_DOMAIN'),
      projectId: this.configService.get('FIREBASE_PROJECT_ID'),
      storageBucket: this.configService.get('FIREBASE_STORAGE_BUCKET'),
      messagingSenderId: this.configService.get('FIREBASE_MESSAGING_SENDER_ID'),
      appId: this.configService.get('FIREBASE_APP_ID'),
      vapidKey: this.configService.get('FIREBASE_VAPID_KEY'),
    };
  }
}
