import { Injectable } from '@nestjs/common';
import { MailerService } from '@nestjs-modules/mailer';

@Injectable()
export class MailService {
  constructor(private readonly mailerService: MailerService) {}

  async storeCreation(to: string, storeDetails: any) {
    try {
      await this.mailerService.sendMail({
        to,
        subject: 'Your Store has been created!',
        template: 'store-registration',
        context: {
          store: storeDetails,
        },
      });

      console.log('Email sent successfully');
    } catch (error) {
      console.error('Error sending email:', error);
    }
  }

  async forgotPassword(to: string, userDetails: any) {
    try {
      await this.mailerService.sendMail({
        to,
        subject: 'Password reset requested',
        template: 'forgot-password',
        context: {
          otp: userDetails.otp,
          userName: userDetails.userName,
        },
      });

      console.log('Email sent successfully');
    } catch (error) {
      console.error('Error sending email:', error);
      throw error;
    }
  }

  async userCreation(to: string, userDetails: any) {
    try {
      await this.mailerService.sendMail({
        to,
        subject: 'Your User Account Is Ready',
        template: 'user-creation',
        context: {
          email: userDetails.email,
          password: userDetails.password,
          loginUrl: userDetails.loginUrl,
        },
      });

      console.log('Email sent successfully');
    } catch (error) {
      console.error('Error sending email:', error);
    }
  }

  async orderNotification(to: string, order: any) {
    try {
      await this.mailerService.sendMail({
        to,
        subject: 'New Order Notification',
        template: 'order-notification',
        context: {
          order: order,
        },
      });

      console.log('Order notification email sent successfully');
    } catch (error) {
      console.error('Error sending order notification email:', error);
    }
  }
}
