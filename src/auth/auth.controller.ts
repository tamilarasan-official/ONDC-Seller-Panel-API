import { Controller, Post, Body, Query, Get, Req } from '@nestjs/common';
import { AuthService } from './auth.service';
import { LoginDto, UserLoginDto } from './dto/login.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { ResponseDto } from 'src/shared/response.dto';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('login')
  async login(@Body() loginDto: LoginDto, @Req() req) {
    const orgCode = req.headers['org-code'];
    if(!orgCode) {
      return new ResponseDto(false, 'Organization code is required', 400);
    }
    return this.authService.login(loginDto, orgCode);
  }

  @Post('user-login')
  async userLogin(@Body() userLoginDto: UserLoginDto, @Req() req) {
    const orgCode = req.headers['org-code'];
    if(!orgCode) {
      return new ResponseDto(false, 'Organization code is required', 400);
    }
    return this.authService.userLogin(userLoginDto, orgCode);
  }

  @Post('refresh-token')
  async refresh(@Body() refreshTokenDto: RefreshTokenDto, @Req() req) {
    const orgCode = req.headers['org-code'];
    if(!orgCode) {
      return new ResponseDto(false, 'Organization code is required', 400);
    }
    return this.authService.refreshToken(refreshTokenDto);
  }

  @Post('forgot-password')
  async forgotPassword(@Body() forgetPasswordDto: ForgotPasswordDto, @Req() req) {
    const orgCode = req.headers['org-code'];
    if(!orgCode) {
      return new ResponseDto(false, 'Organization code is required', 400);
    }
    return this.authService.forgotPassword(forgetPasswordDto, orgCode);
  }

  @Get('validate-token')
  async validateToken(@Query('token') token: string, @Req() req) {
    const orgCode = req.headers['org-code'];
    if(!orgCode) {
      return new ResponseDto(false, 'Organization code is required', 400);
    }
    return this.authService.validateToken(token);
  }

  @Post('reset-password')
  async resetPassword(@Body() resetPasswordDto: ResetPasswordDto, @Req() req) {
    const orgCode = req.headers['org-code'];
    if(!orgCode) {
      return new ResponseDto(false, 'Organization code is required', 400);
    }
    return this.authService.resetPassword(resetPasswordDto);
  }
}
