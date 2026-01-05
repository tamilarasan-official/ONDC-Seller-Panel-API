import { Controller, Post, Body } from '@nestjs/common';
import { ExotelService } from './exotel.service';

@Controller('exotel')
export class ExotelController {
  constructor(private exotel: ExotelService) {}

  @Post('call')
  call(@Body('to') to: string) {
    return this.exotel.makeCall(to);
  }

  @Post('sms')
  sms(@Body() dto: { to: string; message: string }) {
    return this.exotel.sendSms(dto.to, dto.message);
  }
}
