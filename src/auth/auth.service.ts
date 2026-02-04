import {
  BadRequestException,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { UsersService } from '../users/users.service';
import * as bcrypt from 'bcryptjs';
import {
  generateAccessToken,
  generateRefreshToken,
  verifyRefreshToken,
} from '../shared/utils/jwt';
import { LoginWithOtpDto, UserLoginDto } from './dto/login.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { ResponseDto } from 'src/shared/response.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { MailService } from 'src/shared/mail.service';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { InjectRepository } from '@nestjs/typeorm';
import { User } from 'src/users/entities/user.entity';
import { Repository } from 'typeorm';
import { OtpService } from '../otp/otp.service';
import { OtpPurpose } from 'src/otp/entities/otp-verification.entity';

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly mailService: MailService,
    private readonly otpService: OtpService,

    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
  ) { }

  async userLogin(userLoginDto: UserLoginDto, orgCode: string) {

    if (!this.usersService.verifyPasswordStrength(userLoginDto.password).isValid) {
      throw new ResponseDto(false, this.usersService.verifyPasswordStrength(userLoginDto.password).message || 'Password does not meet security requirements', 400);
    }

    const user = await this.usersService.findByEmailOrMobile(
      orgCode,
      userLoginDto.email,
      userLoginDto.phone_number,
    );

    if (!user) {
      throw new ResponseDto(false, 'User not found', 400);
    }

    const valid = await bcrypt.compare(userLoginDto.password, user.password);
    if (!valid) {
      throw new ResponseDto(false, 'Invalid password', 400);
    }

    if (user?.status !== 'active')
      return new ResponseDto(
        false,
        'Access denied. User account is inactive.',
        400,
      );

    await this.userRepository
      .createQueryBuilder()
      .update(User)
      .set({ last_login_at: new Date() })
      .where("id = :id", { id: user.id })
      .execute();

    const payload = {
      id: user.id,
      email: user.email,
      roles: user.roles ? user.roles : [],
      stores: user.store_ids ? user.store_ids : [],
    };

    Logger.log(`User ${user.email} logged in successfully`, 'AuthService');
    if (user.store_ids.length === 0 && [3, 4].includes(user.roles[0])) {
      throw new ResponseDto(false, 'Access denied. User does not belong to any store. Please contact the support team.', 400);
    } else {
      return new ResponseDto(true, 'Authenticated successfully', 200, {
        access_token: generateAccessToken(payload),
        refresh_token: generateRefreshToken(payload),
      });
    }
  }

  async loginWithOtp(loginWithOtpDto: LoginWithOtpDto, orgCode: string) {
    const otpVerificationResult = await this.otpService.verifyOtp({
      phone_number: loginWithOtpDto.phone_number,
      email: loginWithOtpDto.email,
      otp: loginWithOtpDto.otp,
      purpose: OtpPurpose.LOGIN,
    });

    if (!otpVerificationResult.success || !otpVerificationResult.verified) {
      throw new ResponseDto(
        false,
        otpVerificationResult.message || 'OTP verification failed',
        400,
      );
    }

    const user = await this.usersService.findByEmailOrMobile(
      orgCode,
      loginWithOtpDto.email,
      loginWithOtpDto.phone_number,
    );

    if (!user) {
      throw new ResponseDto(false, 'User not found', 400);
    }

    if (!['pending', 'active'].includes(user.status)) {
      throw new ResponseDto(
        false,
        'Access denied. User account is inactive.',
        400,
      );
    }

    const isFirstLogin = user.status === 'pending';

    await this.userRepository.update(user.id, {
      last_login_at: new Date(),
      ...(isFirstLogin && { status: 'active' }),
    });

    await this.userRepository.update(user.id, {
      last_login_at: new Date(),
    });

    const payload = {
      id: user.id,
      email: user.email,
      roles: user.roles ?? [],
      stores: user.store_ids ?? [],
    };

    if (user.store_ids.length === 0 && [3, 4].includes(user.roles[0])) {
      throw new ResponseDto(
        false,
        'Access denied. User does not belong to any store. Please contact support.',
        400,
      );
    }

    return new ResponseDto(true, 'Authenticated successfully', 200, {
      access_token: generateAccessToken(payload),
      refresh_token: generateRefreshToken(payload),
    });
  }

  async refreshToken(refreshTokenDto: RefreshTokenDto) {
    try {
      const user = verifyRefreshToken(refreshTokenDto.refresh_token) as any;
      if (user.stores.length === 0 && [3, 4].includes(user.roles[0])) {
        throw new ResponseDto(false, 'Access denied. User does not belong to any store. Please contact the support team.', 400);
      } else {
        return new ResponseDto(true, 'Token updated', 200, {
          accessToken: generateAccessToken({
            id: user.id,
            email: user.email,
            roles: user.roles,
            stores: user.stores,
          }),
        });
      }
    } catch {
      throw new ResponseDto(false, 'Invalid refresh token', 400);
    }
  }

  private isEmail(value: string): boolean {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
  }

  async forgotPassword(forgotPasswordDto: ForgotPasswordDto, orgCode: string) {

    const { value } = forgotPasswordDto;

    const isEmail = this.isEmail(value);
    const email = isEmail ? value : undefined;
    const phone_number = isEmail ? undefined : value;

    const user = await this.usersService.findByEmailOrMobile(orgCode, email, phone_number);

    if (!user) {
      throw new ResponseDto(false, 'User not found', 404);
    }

    if (user?.status !== 'active')
      return new ResponseDto(
        false,
        'Access denied.User account is inactive. Please contact the administrator.',
        400,
      );

    const resetToken = Math.random().toString(36).substring(2, 15);


    await this.usersService.update(user.id, { reset_token: resetToken });

    const otpResponse = await this.otpService.sendOtp({ email, phone_number: phone_number?.toString(), purpose: OtpPurpose.PASSWORD_RESET });

    if (otpResponse && otpResponse.email) {
      try {
        await this.mailService.forgotPassword(otpResponse.email || '', {
          otp: otpResponse.otp,
          userName: user.name,
        });
        delete otpResponse.otp;
        if (otpResponse.success) {
          return new ResponseDto(true, 'Forgot Password OTP sent successfully via email', 200, otpResponse);
        } else {
          return new ResponseDto(false, otpResponse.message, 400, otpResponse);
        }
      } catch (error) {
        console.error('Error sending email:', error.message);
        return new ResponseDto(true, `Forgot Password OTP failed to send to email - ${email}`, 200, {
          ...otpResponse,
          email_sent: false,
          note: 'Email delivery failed'
        });
      }
    } else if (otpResponse && otpResponse.phone_number) {
      if (otpResponse.success) {
        return new ResponseDto(true, 'Forgot Password OTP sent successfully', 200, otpResponse);
      } else {
        return new ResponseDto(false, otpResponse.message, 400, otpResponse);
      }
    } else {
      throw new BadRequestException(new ResponseDto(false, 'Forgot Password OTP failed to send', 400));
    }
  }

  async validateToken(token: string) {
    const user = await this.userRepository.findOne({
      where: { reset_token: token },
    });

    if (!user) {
      throw new BadRequestException(
        new ResponseDto(
          false,
          'Oops! Your reset link is either invalid or expired. Try requesting a new one.',
          400,
        ),
      );
    }

    Logger.log(`Reset token validated for user: ${user.email}`, 'AuthService');

    return new ResponseDto(true, 'Token is valid', 200);
  }

  async resetPassword(resetPasswordDto: ResetPasswordDto) {
    const user = await this.userRepository.findOne({
      where: { reset_token: resetPasswordDto.reset_token },
    });

    if (!user) {
      throw new ResponseDto(false, 'Invalid or expired reset token', 400);
    }

    if (resetPasswordDto.new_password !== resetPasswordDto.confirm_password) {
      throw new ResponseDto(
        false,
        'New password and confirm password do not match',
        400,
      );
    }

    if (!this.usersService.verifyPasswordStrength(resetPasswordDto.new_password).isValid) {
      throw new ResponseDto(
        false,
        this.usersService.verifyPasswordStrength(resetPasswordDto.new_password).message || 'Password does not meet security requirements',
        400,
      );
    }

    const isMatch = await bcrypt.compare(
      resetPasswordDto.new_password,
      user.password,
    );

    if (isMatch) {
      throw new ResponseDto(
        false,
        'New password cannot be the same as the old password',
        400,
      );
    }

    const hashedPassword = await bcrypt.hash(resetPasswordDto.new_password, 10);

    await this.usersService.update(user.id, {
      password: hashedPassword,
      reset_token: '',
    });

    Logger.log(
      `Password reset successfully for user: ${user.email}`,
      'AuthService',
    );

    return new ResponseDto(true, 'Password reset successfully', 200);
  }
}
