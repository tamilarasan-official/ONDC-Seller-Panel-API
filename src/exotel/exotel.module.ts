import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { ExotelService } from './exotel.service';

@Module({
  imports: [HttpModule],
  providers: [ExotelService],
  exports: [ExotelService],
})
export class ExotelModule {}
