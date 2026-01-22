import { Controller, Post, Body } from '@nestjs/common';
import { ExotelService } from './exotel.service';

@Controller('exotel')
export class ExotelController {
  constructor(private exotel: ExotelService) { }

  @Post()
  call(@Body('from') from: string, @Body('to') to: string, @Body('order_id') order_id: string) {
    return this.exotel.makeCall(from, to, order_id);
  }
}
