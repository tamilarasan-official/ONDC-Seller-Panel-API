import { Injectable, Logger } from '@nestjs/common';
import { MailerService } from '@nestjs-modules/mailer';

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);

  constructor(private readonly mailerService: MailerService) { }

  async storeCreation(to: string, storeDetails: any) {
    try {
      await this.mailerService.sendMail({
        to,
        subject: 'Your Store has been created!',
        template: 'store-registration',
        context: {
          orgCode: storeDetails.orgCode,
          store: storeDetails.store,
        },
      });

      this.logger.log(`Store creation email sent successfully to ${to}`);
    } catch (error) {
      this.logger.error(`Failed to send store creation email to ${to}:`, error);
    }
  }

  async loginOtp(to: string, userDetails: any) {
    try {
      await this.mailerService.sendMail({
        to,
        subject: 'Your Login OTP',
        template: 'login-otp',
        context: {
          otp: userDetails.otp,
          userName: userDetails.userName || 'User',
        },
      });

      this.logger.log(`Login OTP email sent successfully to ${to}`);
    } catch (error) {
      this.logger.error(`Failed to send login OTP email to ${to}:`, error);
      throw error;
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

      this.logger.log(`Password reset email sent successfully to ${to}`);
    } catch (error) {
      this.logger.error(`Failed to send password reset email to ${to}:`, error);
      throw error;
    }
  }

  async userCreation(to: string, userDetails: any) {
    try {
      await this.mailerService.sendMail({
        to,
        subject: "Your User Account Is Ready",
        template: "user-creation",
        context: {
          email: userDetails.email,
          password: userDetails.password,
          loginUrl: userDetails.loginUrl,
          dashboardInfo: userDetails.dashboardInfo || null,
          supportEmail: userDetails.supportEmail,
          brandName: userDetails.brandName || null,
          isValar: userDetails.orgCode === "valar",
          isTazty: userDetails.orgCode === "tazty",
        },
      });

      this.logger.log(`User creation email sent successfully to ${to}`);
    } catch (error) {
      this.logger.error(
        `Failed to send user creation email to ${to}:`,
        error,
      );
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

      this.logger.log(`Order notification email sent successfully to ${to}`);
    } catch (error) {
      this.logger.error(`Failed to send order notification email to ${to}:`, error);
    }
  }

  async settlementNotification(
    to: string,
    settlementDetails: any,
    attachments?: Array<{ filename: string; path: string }>,
  ) {
    try {
      await this.mailerService.sendMail({
        to,
        subject: `Settlement Completed - ${settlementDetails.settlementReferenceId || `Settlement #${settlementDetails.settlementId}`}`,
        template: 'settlement-notification',
        context: {
          orgCode: settlementDetails.orgCode,
          storeName: settlementDetails.storeName,
          settlementId: settlementDetails.settlementId,
          settlementReferenceId: settlementDetails.settlementReferenceId || `SN${String(settlementDetails.settlementId).padStart(3, '0')}`,
          settlementDate: settlementDetails.settlementDate,
          paymentMode: settlementDetails.paymentMode,
          orderCount: settlementDetails.orderCount,
          grossAmount: settlementDetails.grossAmount,
          settlementAmount: settlementDetails.settlementAmount,
        },
        attachments: attachments || [],
      });

      this.logger.log(`Settlement notification email sent successfully to ${to}`);
    } catch (error) {
      this.logger.error(`Failed to send settlement notification email to ${to}:`, error);
      throw error;
    }
  }
}