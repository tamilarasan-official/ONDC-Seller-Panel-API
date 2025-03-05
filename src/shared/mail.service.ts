import { Injectable } from '@nestjs/common';
import { MailerService } from '@nestjs-modules/mailer';

@Injectable()
export class MailService {
  constructor(private readonly mailerService: MailerService) {}

  async storeCreation(to: string, storeName: string) {
    try {
      await this.mailerService.sendMail({
        to,
        subject: 'Your Store has been created!',
        template: '',
        context: {
          storeName,
        },
        text: `Congratulations! Your store "${storeName}" has been successfully created.`,
      });

      console.log('Email sent successfully');
    } catch (error) {
      console.error('Error sending email:', error);
    }
  }
}
