import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { ExotelService } from './exotel.service';
import { ExotelController } from './exotel.controller';

@Module({
  imports: [HttpModule],
  controllers: [ExotelController],   // <-- add this
  providers: [ExotelService],
  exports: [ExotelService],
})
export class ExotelModule { }
