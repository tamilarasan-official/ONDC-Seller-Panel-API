import { Controller, Post, Body, HttpStatus } from '@nestjs/common';
import { OndcService } from './ondc.service';
import { InjectRepository } from '@nestjs/typeorm';
import { StoreSearchDto, ProductSearchDto } from './dto/search.dto';
import { DeliveryChargesDto } from './dto/delivery.charges.dto';

@Controller('ondc')
export class OndcController {
  constructor(
      private readonly ondcService: OndcService,
  ) {}

  @Post('stores')
  async fetchStores(@Body() storeSearchDto: StoreSearchDto) {
    return this.ondcService.fetchStores(storeSearchDto);
  }

  @Post('products')
  async fetchProducts(@Body() productSearchDto: ProductSearchDto) {
    return this.ondcService.fetchProducts(productSearchDto);
  }

  @Post('delivery_charges')
  async fetchDeliveryCharges(@Body() deliveryChargesDto: DeliveryChargesDto) {
    return this.ondcService.fetchDeliveryCharges(deliveryChargesDto);
  }

} 