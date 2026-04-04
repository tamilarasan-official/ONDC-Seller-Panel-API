import {
  BadRequestException,
  ForbiddenException,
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
import { DeviceDetectionService } from './device-detection.service';
import { UserLoginSession } from '../users/entities/user-login-session.entity';

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly mailService: MailService,
    private readonly otpService: OtpService,
    private readonly deviceDetectionService: DeviceDetectionService,

    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    @InjectRepository(UserLoginSession)
    private readonly loginSessionRepository: Repository<UserLoginSession>,
  ) { }

  async userLogin(userLoginDto: UserLoginDto, orgCode: string, req?: any) {
    // Extract device info from headers (backward compatible - headers optional)
    const deviceInfo = this.deviceDetectionService.extractDeviceInfoFromHeaders(req);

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
    }

    // Create login session (only if version is compliant or web)
    try {
      if (orgCode === 'tazty') {
        // Deactivate old sessions for same device (optional - limit to 10 active sessions)
        if (deviceInfo.device_id) {
          const oldSessions = await this.loginSessionRepository.find({
            where: {
              user: { id: user.id },
              device_id: deviceInfo.device_id,
              device_type: deviceInfo.device_type,
              is_active: true,
            },
            order: { last_active_at: 'DESC' },
            take: 10,
          });

          // Deactivate sessions beyond the 10th
          if (oldSessions.length >= 10) {
            const sessionsToDeactivate = oldSessions.slice(9);
            for (const session of sessionsToDeactivate) {
              session.is_active = false;
              await this.loginSessionRepository.save(session);
            }
          }
        }

        const loginSession = this.loginSessionRepository.create({
          user: { id: user.id },
          device_type: deviceInfo.device_type,
          device_id: deviceInfo.device_id,
          app_version: deviceInfo.app_version,
          version_code: deviceInfo.version_code,
          user_agent: deviceInfo.user_agent,
          platform: deviceInfo.platform,
          ip_address: req?.ip || req?.connection?.remoteAddress,
          is_active: true,
          last_active_at: new Date(),
        });

        await this.loginSessionRepository.save(loginSession);
      } else {
        Logger.log(`User ${user.email} logged in successfully`, 'AuthService');
      }
    } catch (error) {
      // Log error but don't fail login if session creation fails
      Logger.error(
        `Failed to create login session for user ${user.id}: ${error.message}`,
        'AuthService',
      );
    }

    return new ResponseDto(true, 'Authenticated successfully', 200, {
      access_token: generateAccessToken(payload),
      refresh_token: generateRefreshToken(payload),
    });
  }

  async loginWithOtp(loginWithOtpDto: LoginWithOtpDto, orgCode: string, req?: any) {
    // Extract device info from headers (Option 1: Header-based approach)
    const deviceInfo = this.deviceDetectionService.extractDeviceInfoFromHeaders(req);

    // iOS review / test bypass: allow a specific email to skip OTP verification
    const emailLower = loginWithOtpDto.email?.toLowerCase();
    const bypassEmail = process.env.IOS_REVIEW_BYPASS_EMAIL?.toLowerCase();
    const bypassEnabled =
      (process.env.IOS_REVIEW_BYPASS_ENABLED || 'false').toLowerCase() === 'true';
    const isBypassUser = bypassEnabled && emailLower && bypassEmail && emailLower === bypassEmail;

    if (!isBypassUser) {
      const otpVerificationResult = await this.otpService.verifyOtp({
        phone_number: loginWithOtpDto.phone_number,
        email: emailLower,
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
    } else {
      Logger.warn(
        `Bypassing OTP verification for review user ${emailLower}`,
        'AuthService',
      );
    }

    const user = await this.usersService.findByEmailOrMobile(
      orgCode,
      loginWithOtpDto.email?.toLowerCase(),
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

    // Create login session (only if version is compliant or web)
    try {
      if (orgCode === 'tazty') {
        // Deactivate old sessions for same device (optional - limit to 10 active sessions)
        if (deviceInfo.device_id) {
          const oldSessions = await this.loginSessionRepository.find({
            where: {
              user: { id: user.id },
              device_id: deviceInfo.device_id,
              device_type: deviceInfo.device_type,
              is_active: true,
            },
            order: { last_active_at: 'DESC' },
            take: 10,
          });

          // Deactivate sessions beyond the 10th
          if (oldSessions.length >= 10) {
            const sessionsToDeactivate = oldSessions.slice(9);
            for (const session of sessionsToDeactivate) {
              session.is_active = false;
              await this.loginSessionRepository.save(session);
            }
          }
        }

        const loginSession = this.loginSessionRepository.create({
          user: { id: user.id },
          device_type: deviceInfo.device_type,
          device_id: deviceInfo.device_id,
          app_version: deviceInfo.app_version,
          version_code: deviceInfo.version_code,
          user_agent: deviceInfo.user_agent,
          platform: deviceInfo.platform,
          ip_address: req?.ip || req?.connection?.remoteAddress,
          is_active: true,
          last_active_at: new Date(),
        });

        await this.loginSessionRepository.save(loginSession);
      } else {
        Logger.log(`User ${user.email} logged in successfully`, 'AuthService');
      }
    } catch (error) {
      // Log error but don't fail login if session creation fails
      Logger.error(
        `Failed to create login session for user ${user.id}: ${error.message}`,
        'AuthService',
      );
    }

    return new ResponseDto(true, 'Authenticated successfully', 200, {
      access_token: generateAccessToken(payload),
      refresh_token: generateRefreshToken(payload),
    });
  }

  async refreshToken(refreshTokenDto: RefreshTokenDto) {
    let user: any;
    try {
      user = verifyRefreshToken(refreshTokenDto.refresh_token);
    } catch (err: any) {
      if (err?.name === 'TokenExpiredError') {
        throw new UnauthorizedException(new ResponseDto(false, 'Refresh token expired. Please log in again.', 401));
      }
      throw new BadRequestException(new ResponseDto(false, 'Invalid refresh token', 400));
    }

    if (user.stores?.length === 0 && [3, 4].includes(user.roles?.[0])) {
      throw new ForbiddenException(new ResponseDto(false, 'Access denied. User does not belong to any store. Please contact the support team.', 403));
    }

    return new ResponseDto(true, 'Token updated', 200, {
      accessToken: generateAccessToken({
        id: user.id,
        email: user.email,
        roles: user.roles,
        stores: user.stores,
      }),
      refresh_token: generateRefreshToken({
        id: user.id,
        email: user.email,
        roles: user.roles,
        stores: user.stores,
      }),
    });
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

    const otpResponse = await this.otpService.sendOtp({ email, phone_number: phone_number?.toString(), purpose: OtpPurpose.PASSWORD_RESET }, undefined);

    if (otpResponse && otpResponse.email) {
      // Email is already sent by sendOtp method, just format the response
      delete otpResponse.otp;
      if (otpResponse.success) {
        return new ResponseDto(true, 'Forgot Password OTP sent successfully via email', 200, otpResponse);
      } else {
        return new ResponseDto(false, otpResponse.message, 400, otpResponse);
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
