import { Controller, Post, Body, HttpStatus } from '@nestjs/common';
import { OndcService } from './ondc.service';
import { InjectRepository } from '@nestjs/typeorm';
import { StoreSearchDto } from './dto/store.dto';

@Controller('ondc')
export class OndcController {
  constructor(
      private readonly ondcService: OndcService,
  ) {}

  @Post('stores')
  async fetchStores(@Body() storeSearchDto: StoreSearchDto) {
    return this.ondcService.fetchStores(storeSearchDto);
  }

} 