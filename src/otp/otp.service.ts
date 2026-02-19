import {
  Injectable,
  Logger,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, LessThan, In, MoreThan } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import {
  OtpVerification,
  OtpPurpose,
} from './entities/otp-verification.entity';
import { AirtelSmsProvider, MessageType } from './providers/airtel-sms.provider';
import { SendOtpDto, VerifyOtpDto } from './dto/send-otp.dto';
import { OtpResponseDto, SmsResponseDto, VerifyOtpResponseDto } from './dto/otp-response.dto';
import { ResponseDto } from '../shared/response.dto';
import { User } from 'src/users/entities/user.entity';
import { SendSmsDto } from './dto/send-sms.dto';
import { MailService } from 'src/shared/mail.service';

@Injectable()
export class OtpService {
  private readonly logger = new Logger(OtpService.name);

  constructor(
    @InjectRepository(OtpVerification)
    private readonly otpRepository: Repository<OtpVerification>,
    private readonly airtelSmsProvider: AirtelSmsProvider,
    private readonly mailService: MailService,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
  ) { }

  /**
   * Send OTP for phone number verification
   */
  async sendOtp(sendOtpDto: SendOtpDto, req?: Request) {
    try {
      const { phone_number = undefined, email = undefined, purpose = OtpPurpose.REGISTRATION } = sendOtpDto;

      // Clean phone number
      const cleanPhoneNumber = phone_number ? this.cleanPhoneNumber(phone_number) : undefined;

      let user: any = null;
      if (purpose === OtpPurpose.REGISTRATION) {

        if (!email) {
          const existingUser = await this.userRepository.findOne({
            where: [
              { phone_number: phone_number, status: In(['active', 'inactive']) },
            ],
          });

          if (existingUser) {
            throw new BadRequestException('User account already exists with this phone number');
          }
        } else {
          const existingUser = await this.userRepository.findOne({
            where: [
              { email: email?.toLowerCase() },
              { phone_number: phone_number },
              { status: In(['active', 'inactive']) }
            ],
          });

          if (existingUser) {
            throw new BadRequestException('User account already exists with this email or phone number');
          }

        }

      }
      else if (purpose === OtpPurpose.LOGIN) {
        console.log('email: ', email);
        const qb = this.userRepository.createQueryBuilder('user');

        // qb.where('user.status = :status', { status: 'active' });

        if (email) {
          qb.andWhere('LOWER(user.email) = LOWER(:email)', { email: email?.toLowerCase() });
        }

        if (cleanPhoneNumber) {
          qb.andWhere('user.phone_number = :phone', {
            phone: cleanPhoneNumber,
          });
        }

        user = await qb.getOne();

        if (!user) {
          throw new BadRequestException('User not found');
        }

        let query: any = {
          purpose: purpose,
          // is_verified: false,
          expires_at: MoreThan(new Date(Date.now() - 5 * 60 * 1000)),
        }
        if (cleanPhoneNumber) {
          query.phone_number = cleanPhoneNumber;
        }
        if (email) {
          query.email = email?.toLowerCase();
        }

        const otpRecord = await this.otpRepository.find({
          where: query,
          order: {
            created_at: 'DESC',
          },
        });

        if (otpRecord.length >= 5) {
          // if(otpRecord.attempts >= otpRecord.max_attempts && otpRecord.updated_at < new Date(Date.now() - 5 * 60 * 1000)){
          console.log('OTP multiple retries exceeded');
          const response: OtpResponseDto = {
            success: false,
            message: 'OTP multiple retries exceeded',
            phone_number: cleanPhoneNumber,
            email: email?.toLowerCase(),
            timestamp: new Date(),
            expires_in_minutes: 0,
          };
          return response;
        }
      }
      else if (purpose === OtpPurpose.PASSWORD_RESET) {
        let query: any = {
          purpose: purpose,
          // is_verified: false,
          expires_at: MoreThan(new Date(Date.now() - 5 * 60 * 1000)),
        }
        if (cleanPhoneNumber) {
          query.phone_number = cleanPhoneNumber;
        }
        if (email) {
          query.email = email?.toLowerCase();
        }

        const otpRecord = await this.otpRepository.find({
          where: query,
          order: {
            created_at: 'DESC',
          },
        });
        if (otpRecord.length >= 5) {
          // if(otpRecord.attempts >= otpRecord.max_attempts && otpRecord.updated_at < new Date(Date.now() - 5 * 60 * 1000)){
          console.log('OTP multiple retries exceeded');
          const response: OtpResponseDto = {
            success: false,
            message: 'OTP multiple retries exceeded',
            phone_number: cleanPhoneNumber,
            email: email?.toLowerCase(),
            timestamp: new Date(),
            expires_in_minutes: 0,
          };
          return response;
        }

      }

      // Check for rate limiting (optional)
      // await this.checkRateLimit(purpose, email, cleanPhoneNumber);

      // Generate 4-digit OTP
      const otp = this.generate4DigitOtp();

      // Calculate expiry time based on purpose
      // All purposes: 1 minute
      const expirationMinutes = 1;
      const expiresAt = new Date(Date.now() + expirationMinutes * 60 * 1000);

      // Create OTP message
      const message = this.createOtpMessage(otp, purpose);

      // Store OTP in database
      if (cleanPhoneNumber) {
        await this.storeOtp(cleanPhoneNumber, '', otp, purpose, expiresAt);
      } else if (email) {
        // Send appropriate email based on purpose
        if (purpose === OtpPurpose.PASSWORD_RESET) {
          await this.mailService.forgotPassword(email?.toLowerCase(), {
            otp,
            userName: user?.name, // fetch from DB
          });
        } else {
          // For LOGIN and REGISTRATION, use loginOtp template
          await this.mailService.loginOtp(email?.toLowerCase(), {
            otp,
            userName: user?.name, // fetch from DB
          });
        }
        await this.storeOtp('', email?.toLowerCase(), otp, purpose, expiresAt);
      } else {
        throw new BadRequestException(
          `Please provide a phone number or email`,
        );
      }

      let smsResponse;
      if (cleanPhoneNumber) {
        // Send SMS via Airtel
        smsResponse = await this.airtelSmsProvider.sendSms(
          cleanPhoneNumber,
          message,
          MessageType.SERVICE_IMPLICIT,
          "VALRCO",
          "1007366283409731869"
        );

        if (smsResponse.messageRequestId) {

          this.logger.log(
            `OTP sent successfully to ${cleanPhoneNumber} for ${purpose}`,
          );

          const response: OtpResponseDto = {
            success: true,
            message: 'OTP sent successfully',
            phone_number: phone_number,
            expires_in_minutes: expirationMinutes,
            messageRequestId: smsResponse.messageRequestId,
            timestamp: new Date(),
            // Include OTP only in development mode
            // ...(process.env.NODE_ENV === 'development' && { otp: otp }),
          };

          return response;
        } else {
          throw new BadRequestException('Failed to send SMS');
        }
      } else {
        const response: OtpResponseDto = {
          success: true,
          message: 'OTP sent successfully',
          email: email,
          expires_in_minutes: expirationMinutes,
          timestamp: new Date(),
          // otp: otp,
        };
        return response;
      }
    } catch (error) {
      this.logger.error(
        `Failed to send OTP to ${sendOtpDto.phone_number}:`,
        error.message,
      );
      throw new BadRequestException(error.message);
    }
  }

  /**
   * Verify OTP
   */
  async verifyOtp(
    verifyOtpDto: VerifyOtpDto,
  ): Promise<VerifyOtpResponseDto> {
    try {
      const {
        phone_number = undefined,
        email = undefined,
        otp,
        purpose = OtpPurpose.REGISTRATION,
      } = verifyOtpDto;

      // Normalize email - trim whitespace and check if it's a non-empty string
      const normalizedEmail = email && typeof email === 'string' && email.trim() ? email.trim() : undefined;
      console.log('normalizedEmail: ', normalizedEmail);
      // Clean phone number
      const cleanPhoneNumber = phone_number ? this.cleanPhoneNumber(phone_number) : undefined;

      // Find the latest OTP for this phone number and purpose
      let otpRecord;
      if (cleanPhoneNumber) {
        otpRecord = await this.otpRepository.findOne({
          where: {
            phone_number: cleanPhoneNumber,
            purpose: purpose,
            is_verified: false,
          },
          order: {
            created_at: 'DESC',
          },
        });
      } else if (normalizedEmail) {
        otpRecord = await this.otpRepository.findOne({
          where: {
            email: normalizedEmail?.toLowerCase(),
            purpose: purpose,
            is_verified: false,
          },
          order: {
            created_at: 'DESC',
          },
        });
      }
      else {
        throw new BadRequestException(
          `Please provide a phone number or email`,
        );
      }

      console.log('otpRecord: ', JSON.stringify(otpRecord));

      if (!otpRecord) {
        return {
          success: false,
          message: 'OTP not found or already verified',
          verified: false,
          phone_number: phone_number,
          email: normalizedEmail,
          timestamp: new Date(),
        };
      }
      // Check if OTP is expired
      if (otpRecord.expires_at < new Date()) {
        return {
          success: false,
          message: 'OTP has expired',
          verified: false,
          phone_number: phone_number,
          email: normalizedEmail,
          timestamp: new Date(),
        };
      }

      // Check if max attempts exceeded
      if (otpRecord.attempts >= otpRecord.max_attempts) {
        return {
          success: false,
          message: 'Maximum verification attempts exceeded',
          verified: false,
          phone_number: phone_number,
          email: normalizedEmail,
          attempts_remaining: 0,
          timestamp: new Date(),
        };
      }

      // Increment attempts
      otpRecord.attempts += 1;
      await this.otpRepository.save(otpRecord);

      // Verify OTP
      if (otpRecord.otp === otp) {
        // Mark as verified
        otpRecord.is_verified = true;
        otpRecord.verified_at = new Date();
        await this.otpRepository.save(otpRecord);

        this.logger.log(`OTP verified successfully for ${cleanPhoneNumber}`);

        if (purpose === OtpPurpose.REGISTRATION) {
          const response: VerifyOtpResponseDto = {
            success: true,
            message: 'OTP verified successfully',
            verified: true,
            phone_number: phone_number,
            timestamp: new Date(),
          };

          return response;
        }
        else if (purpose === OtpPurpose.LOGIN && phone_number) {
          const user = await this.userRepository.findOne({
            where: { phone_number: cleanPhoneNumber },
          });

          if (!user) {
            const attemptsRemaining = otpRecord.max_attempts - otpRecord.attempts;

            return {
              success: false,
              message: 'User not found',
              verified: false,
              phone_number,
              attempts_remaining: attemptsRemaining,
              timestamp: new Date(),
            };
          }

          return {
            success: true,
            message: 'OTP verified successfully',
            verified: true,
            phone_number,
            timestamp: new Date(),
          };
        }
        else if (purpose === OtpPurpose.LOGIN && normalizedEmail) {
          const user = await this.userRepository.findOne({
            where: { email: normalizedEmail.toLowerCase() },
          });

          if (!user) {
            const attemptsRemaining =
              otpRecord.max_attempts - otpRecord.attempts;

            return {
              success: false,
              message: 'User not found',
              verified: false,
              email: normalizedEmail,
              attempts_remaining: attemptsRemaining,
              timestamp: new Date(),
            };
          }

          return {
            success: true,
            message: 'OTP verified successfully',
            verified: true,
            email: normalizedEmail,
            timestamp: new Date(),
          };
        }
        else if (purpose === OtpPurpose.PASSWORD_RESET && phone_number) {
          const user = await this.userRepository.findOne({
            where: { phone_number: cleanPhoneNumber },
          });

          if (!user || !user.reset_token) {
            const attemptsRemaining = otpRecord.max_attempts - otpRecord.attempts;

            return {
              success: false,
              message: 'Invalid password reset request',
              verified: false,
              phone_number,
              attempts_remaining: attemptsRemaining,
              timestamp: new Date(),
            };
          }

          return {
            success: true,
            message: 'OTP verified successfully',
            verified: true,
            phone_number,
            reset_token: user.reset_token,
            timestamp: new Date(),
          };
        }
        else if (purpose === OtpPurpose.PASSWORD_RESET && normalizedEmail) {
          const user = await this.userRepository.findOne({
            where: { email: normalizedEmail.toLowerCase() },
          });

          if (!user || !user.reset_token) {
            return {
              success: false,
              message: 'Invalid password reset request',
              verified: false,
              email: normalizedEmail,
              timestamp: new Date(),
            };
          }

          return {
            success: true,
            message: 'OTP verified successfully',
            verified: true,
            email: normalizedEmail,
            reset_token: user.reset_token,
            timestamp: new Date(),
          };
        }
        else {
          throw new BadRequestException(
            `Please provide a phone number or email`,
          );
        }

      }
      else {
        const attemptsRemaining = otpRecord.max_attempts - otpRecord.attempts;

        this.logger.warn(
          `Invalid OTP attempt for ${cleanPhoneNumber}. Attempts remaining: ${attemptsRemaining}`,
        );

        const response: VerifyOtpResponseDto = {
          success: false,
          message: `Invalid OTP. ${attemptsRemaining} attempts remaining`,
          verified: false,
          phone_number: phone_number,
          email: normalizedEmail,
          attempts_remaining: attemptsRemaining,
          timestamp: new Date(),
        };

        return response;
      }
    } catch (error) {
      this.logger.error(
        `Failed to verify OTP for ${verifyOtpDto.phone_number}:`,
        error.message,
      );
      return {
        success: false,
        message: error.message,
        verified: false,
        timestamp: new Date(),
      };
    }
  }

  /**
   * Check if phone number is verified
   */
  async isPhoneVerified(
    phoneNumber: string,
    purpose: OtpPurpose = OtpPurpose.REGISTRATION,
  ): Promise<boolean> {
    const cleanPhoneNumber = this.cleanPhoneNumber(phoneNumber);

    const verifiedOtp = await this.otpRepository.findOne({
      where: {
        phone_number: cleanPhoneNumber,
        purpose: purpose,
        is_verified: true,
      },
    });

    return !!verifiedOtp;
  }

  /**
   * Clean up expired OTPs (run as cron job)
   */
  async cleanupExpiredOtps(): Promise<void> {
    try {
      const result = await this.otpRepository.delete({
        expires_at: LessThan(new Date()),
      });

      this.logger.log(`Cleaned up ${result.affected} expired OTP records`);
    } catch (error) {
      this.logger.error('Failed to cleanup expired OTPs:', error.message);
    }
  }

  // Private helper methods

  private generate4DigitOtp(): string {
    return Math.floor(1000 + Math.random() * 9000).toString();
  }

  private createOtpMessage(otp: string, purpose: OtpPurpose): string {
    const purposeText =
      purpose === OtpPurpose.REGISTRATION ? 'registration' : 'verification';
    return `Your Valar Verification code is ${otp}. Never share this OTP. Thanks, Valar Digital`;
  }

  private async storeOtp(
    phoneNumber: string,
    email: string,
    otp: string,
    purpose: OtpPurpose,
    expiresAt: Date,
  ): Promise<void> {
    // Invalidate any existing unverified OTPs for this phone number and purpose
    if (phoneNumber) {
      // await this.otpRepository.update(
      //   {
      //     phone_number: phoneNumber,
      //     purpose: purpose,
      //     is_verified: false,
      //   },
      //   {
      //     is_verified: true, // Mark as "used" so they can't be verified
      //   },
      // );

      // Create new OTP record
      const otpRecord = this.otpRepository.create({
        phone_number: phoneNumber,
        otp: otp,
        purpose: purpose,
        expires_at: expiresAt,
      });

      await this.otpRepository.save(otpRecord);

    } else if (email) {

      // await this.otpRepository.update(
      //   {
      //     email: email,
      //     purpose: purpose,
      //     is_verified: false,
      //   },
      //   {
      //     is_verified: true, // Mark as "used" so they can't be verified
      //   },
      // );

      // Create new OTP record
      const otpRecord = this.otpRepository.create({
        email: email,
        otp: otp,
        purpose: purpose,
        expires_at: expiresAt,
      });

      await this.otpRepository.save(otpRecord);

    } else {
      throw new BadRequestException(
        `Please provide a phone number or email`,
      );
    }

  }

  private async checkRateLimit(
    purpose: OtpPurpose,
    email?: string,
    phoneNumber?: string,
  ): Promise<void> {
    // Check if an OTP was sent in the last 5 minutes
    let recentOtp;
    if (phoneNumber) {
      recentOtp = await this.otpRepository.findOne({
        where: {
          phone_number: phoneNumber,
          purpose: purpose,
        },
        order: {
          created_at: 'DESC',
        },
      });
    }
    else if (email) {
      recentOtp = await this.otpRepository.findOne({
        where: {
          email: email,
          purpose: purpose,
        },
        order: {
          created_at: 'DESC',
        },
      });
    }

    if (recentOtp) {
      const timeSinceLastOtp = Date.now() - recentOtp.created_at.getTime();
      const rateLimitMinutes = 5;

      if (timeSinceLastOtp < rateLimitMinutes * 60 * 1000) {
        const waitTime = Math.ceil(
          (rateLimitMinutes * 60 * 1000 - timeSinceLastOtp) / 1000,
        );
        throw new ConflictException(
          `Please wait ${waitTime} seconds before requesting another OTP`,
        );
      }
    }
  }

  private cleanPhoneNumber(phoneNumber: string): string {
    // Remove all non-numeric characters
    const cleaned = phoneNumber.replace(/\D/g, '');

    // Handle Indian phone numbers
    if (cleaned.startsWith('91') && cleaned.length === 12) {
      return cleaned.slice(2);
    } else if (cleaned.length === 10 && /^[6-9]/.test(cleaned)) {
      return cleaned;
    }

    throw new BadRequestException(
      `Invalid Indian mobile number: ${phoneNumber}`,
    );
  }

  async sendServiceSMS(SendSmsDto: SendSmsDto): Promise<SmsResponseDto> {
    try {
      const { phone_numbers = [], message, message_type, templateId, header } = SendSmsDto;
      const failedPhoneNumbers: string[] = [];

      for (const phone of phone_numbers) {
        try {
          const smsResponse = await this.airtelSmsProvider.sendSms(
            phone,
            message,
            message_type,
            header,
            templateId);
          if (smsResponse.messageRequestId) {
            this.logger.log(
              `SMS sent successfully to ${phone}`,
            );
          } else {
            failedPhoneNumbers.push(phone);
          }
        } catch (error) {
          this.logger.error(`Failed to send SMS to ${phone}:`, error.message);
          failedPhoneNumbers.push(phone);
        }
      }
      if (failedPhoneNumbers.length === 0) {
        return { success: true, message: 'SMS sent successfully' };
      } else {
        return { success: false, message: 'SMS failed for some numbers', failed_phone_number: failedPhoneNumbers };
      }
    } catch (error) {
      this.logger.error(`Failed to send service SMS:`, error.message);
      return { success: false, message: 'SMS sending failed', failed_phone_number: [] };
    }
  }
}
