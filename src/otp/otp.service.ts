import {
  Injectable,
  Logger,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, LessThan } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import {
  OtpVerification,
  OtpPurpose,
} from './entities/otp-verification.entity';
import { AirtelSmsProvider } from './providers/airtel-sms.provider';
import { SendOtpDto, VerifyOtpDto } from './dto/send-otp.dto';
import { OtpResponseDto, VerifyOtpResponseDto } from './dto/otp-response.dto';
import { ResponseDto } from '../shared/response.dto';

@Injectable()
export class OtpService {
  private readonly logger = new Logger(OtpService.name);

  constructor(
    @InjectRepository(OtpVerification)
    private readonly otpRepository: Repository<OtpVerification>,
    private readonly airtelSmsProvider: AirtelSmsProvider,
    private readonly configService: ConfigService,
  ) { }

  /**
   * Send OTP for phone number verification
   */
  async sendOtp(sendOtpDto: SendOtpDto) {
    try {
      const { phone_number, email, purpose = OtpPurpose.REGISTRATION } = sendOtpDto;

      // Clean phone number
      const cleanPhoneNumber = this.cleanPhoneNumber(phone_number);

      // Check for rate limiting (optional)
      await this.checkRateLimit(cleanPhoneNumber, purpose);

      // Generate 4-digit OTP
      const otp = this.generate4DigitOtp();

      // Calculate expiry time (10 minutes from now)
      const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

      // Create OTP message
      const message = this.createOtpMessage(otp, purpose);

      // Store OTP in database
      await this.storeOtp(cleanPhoneNumber, otp, purpose, expiresAt);

      let smsResponse;
      if (!email) {
        // Send SMS via Airtel
        smsResponse = await this.airtelSmsProvider.sendSms(
          cleanPhoneNumber,
          message,
        );
        
        if (smsResponse.messageRequestId) {

          this.logger.log(
            `OTP sent successfully to ${cleanPhoneNumber} for ${purpose}`,
          );

          const response: OtpResponseDto = {
            success: true,
            message: 'OTP sent successfully',
            phone_number: phone_number,
            expires_in_minutes: 10,
            messageRequestId: smsResponse.messageRequestId,
            timestamp: new Date(),
            // Include OTP only in development mode
            ...(process.env.NODE_ENV === 'development' && { otp: otp }),
          };

          return new ResponseDto(true, 'OTP sent successfully', 200, response);
        } else {
          throw new BadRequestException('Failed to send SMS');
        }
      } else {
        return otp;
      }
    } catch (error) {
      this.logger.error(
        `Failed to send OTP to ${sendOtpDto.phone_number}:`,
        error.message,
      );
      return new ResponseDto(false, error.message, 400);
    }
  }

  /**
   * Verify OTP
   */
  async verifyOtp(
    verifyOtpDto: VerifyOtpDto,
  ): Promise<ResponseDto<VerifyOtpResponseDto>> {
    try {
      const {
        phone_number,
        otp,
        purpose = OtpPurpose.REGISTRATION,
      } = verifyOtpDto;

      // Clean phone number
      const cleanPhoneNumber = this.cleanPhoneNumber(phone_number);

      // Find the latest OTP for this phone number and purpose
      const otpRecord = await this.otpRepository.findOne({
        where: {
          phone_number: cleanPhoneNumber,
          purpose: purpose,
          is_verified: false,
        },
        order: {
          created_at: 'DESC',
        },
      });

      if (!otpRecord) {
        return new ResponseDto(
          false,
          'OTP not found or already verified',
          400,
          {
            success: false,
            message: 'OTP not found or already verified',
            verified: false,
            phone_number: phone_number,
            timestamp: new Date(),
          },
        );
      }

      // Check if OTP is expired
      if (otpRecord.expires_at < new Date()) {
        return new ResponseDto(false, 'OTP has expired', 400, {
          success: false,
          message: 'OTP has expired',
          verified: false,
          phone_number: phone_number,
          timestamp: new Date(),
        });
      }

      // Check if max attempts exceeded
      if (otpRecord.attempts >= otpRecord.max_attempts) {
        return new ResponseDto(
          false,
          'Maximum verification attempts exceeded',
          400,
          {
            success: false,
            message: 'Maximum verification attempts exceeded',
            verified: false,
            phone_number: phone_number,
            attempts_remaining: 0,
            timestamp: new Date(),
          },
        );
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

        const response: VerifyOtpResponseDto = {
          success: true,
          message: 'OTP verified successfully',
          verified: true,
          phone_number: phone_number,
          timestamp: new Date(),
        };

        return new ResponseDto(
          true,
          'OTP verified successfully',
          200,
          response,
        );
      } else {
        const attemptsRemaining = otpRecord.max_attempts - otpRecord.attempts;

        this.logger.warn(
          `Invalid OTP attempt for ${cleanPhoneNumber}. Attempts remaining: ${attemptsRemaining}`,
        );

        const response: VerifyOtpResponseDto = {
          success: false,
          message: `Invalid OTP. ${attemptsRemaining} attempts remaining`,
          verified: false,
          phone_number: phone_number,
          attempts_remaining: attemptsRemaining,
          timestamp: new Date(),
        };

        return new ResponseDto(
          false,
          `Invalid OTP. ${attemptsRemaining} attempts remaining`,
          400,
          response,
        );
      }
    } catch (error) {
      this.logger.error(
        `Failed to verify OTP for ${verifyOtpDto.phone_number}:`,
        error.message,
      );
      return new ResponseDto(false, error.message, 400);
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
    otp: string,
    purpose: OtpPurpose,
    expiresAt: Date,
  ): Promise<void> {
    // Invalidate any existing unverified OTPs for this phone number and purpose
    await this.otpRepository.update(
      {
        phone_number: phoneNumber,
        purpose: purpose,
        is_verified: false,
      },
      {
        is_verified: true, // Mark as "used" so they can't be verified
      },
    );

    // Create new OTP record
    const otpRecord = this.otpRepository.create({
      phone_number: phoneNumber,
      otp: otp,
      purpose: purpose,
      expires_at: expiresAt,
    });

    await this.otpRepository.save(otpRecord);
  }

  private async checkRateLimit(
    phoneNumber: string,
    purpose: OtpPurpose,
  ): Promise<void> {
    // Check if an OTP was sent in the last 2 minutes
    const recentOtp = await this.otpRepository.findOne({
      where: {
        phone_number: phoneNumber,
        purpose: purpose,
      },
      order: {
        created_at: 'DESC',
      },
    });

    if (recentOtp) {
      const timeSinceLastOtp = Date.now() - recentOtp.created_at.getTime();
      const rateLimitMinutes = 2;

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
      return cleaned;
    } else if (cleaned.length === 10 && /^[6-9]/.test(cleaned)) {
      return `91${cleaned}`;
    }

    throw new BadRequestException(
      `Invalid Indian mobile number: ${phoneNumber}`,
    );
  }
}
