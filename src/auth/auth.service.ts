import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { UsersService } from '../users/users.service';
import * as bcrypt from 'bcryptjs';
import {
  generateAccessToken,
  generateRefreshToken,
  verifyRefreshToken,
} from '../shared/utils/jwt';
import { LoginDto } from './dto/login.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { ResponseDto } from 'src/shared/response.dto';

@Injectable()
export class AuthService {
  constructor(private readonly usersService: UsersService) {}

  async login(loginDto: LoginDto) {
    const user = await this.usersService.findByEmail(loginDto.email);
    if (!user) {
      throw new ResponseDto(false, 'Invalid email', 400);
    }

    const valid = await bcrypt.compare(loginDto.password, user.password);
    if (!valid) {
      throw new ResponseDto(false, 'Invalid password', 400);
    }

    const payload = {
      id: user.id,
      email: user.email,
      roles: user.roles ? user.roles : [],
      stores: user.store_ids ? user.store_ids : [],
    };

    Logger.log(`User ${user.email} logged in successfully`, 'AuthService');

    console.log(`user`, user);

    return new ResponseDto(true, 'Authenticated successfully', 200, {
      access_token: generateAccessToken(payload),
      refresh_token: generateRefreshToken(payload),
    });
  }

  async refreshToken(refreshTokenDto: RefreshTokenDto) {
    try {
      const user = verifyRefreshToken(refreshTokenDto.refresh_token) as any;
      return new ResponseDto(true, 'Token updated', 200, {
        accessToken: generateAccessToken({ id: user.id, email: user.email, role: user.roles, stores: user.stores }),
      });
    } catch {
      throw new ResponseDto(false, 'Invalid refresh token', 400);
    }
  }
}
