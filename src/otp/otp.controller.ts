import { Controller, Post, Body, Req, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { OtpService } from './otp.service';
import { SendOtpDto, VerifyOtpDto } from './dto/send-otp.dto';
import { OtpResponseDto, SmsResponseDto, VerifyOtpResponseDto } from './dto/otp-response.dto';
import { ResponseDto } from '../shared/response.dto';
import { SendSmsDto } from './dto/send-sms.dto';
import { JwtAuthGuard } from 'src/auth/jwt-auth.guard';

@ApiTags('OTP Verification')
@Controller('otp')
@UseGuards(JwtAuthGuard)
export class OtpController {
  constructor(private readonly otpService: OtpService) {}

  @Post('send')
  @ApiOperation({
    summary: 'Send OTP for phone verification',
    description:
      'Send 4-digit OTP to phone number for registration verification',
  })
  @ApiResponse({
    status: 200,
    description: 'OTP sent successfully',
    type: ResponseDto<OtpResponseDto>,
  })
  @ApiResponse({
    status: 400,
    description: 'Invalid phone number or rate limit exceeded',
  })
  async sendOtp(
    @Body() sendOtpDto: SendOtpDto, 
    @Req() req
  ) {
     
    return await this.otpService.sendOtp(sendOtpDto, req);
  }

  @Post('verify')
  @ApiOperation({
    summary: 'Verify OTP',
    description: 'Verify 4-digit OTP sent to phone number',
  })
  @ApiResponse({
    status: 200,
    description: 'OTP verified successfully',
    type: ResponseDto<VerifyOtpResponseDto>,
  })
  @ApiResponse({
    status: 400,
    description: 'Invalid or expired OTP',
  })
  async verifyOtp(
    @Body() verifyOtpDto: VerifyOtpDto,
    @Req() req
  ): Promise<ResponseDto<VerifyOtpResponseDto>> {
    const otpResponse: VerifyOtpResponseDto = await this.otpService.verifyOtp(verifyOtpDto);
    return new ResponseDto(
      otpResponse.success,
      otpResponse.message,
      otpResponse.success ? 200 : 400,
      otpResponse
    );
  }

  @Post('send-sms')
  async sendWishes(@Body() sendSmsDto: SendSmsDto): Promise<ResponseDto<SmsResponseDto>>{
    const smsResponse: SmsResponseDto = await this.otpService.sendServiceSMS(sendSmsDto);
    return new ResponseDto(true, 'SMS sent successfully', 200, smsResponse);
  }

}
