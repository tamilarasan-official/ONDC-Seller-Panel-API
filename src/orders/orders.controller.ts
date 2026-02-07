import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  Query,
  Logger,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from 'src/auth/jwt-auth.guard';
import { OrdersService } from './orders.service';
import { CreateOrderDto } from './dto/create-order.dto';
import { PreparationTimeDto, UpdateOrderCancelDto, UpdateOrderDto } from './dto/update-order.dto';
import { CartDto } from './dto/cart.dto';
import {
  GenerateInvoiceDto,
  ReturnInvoiceDto,
} from './dto/generate-invoice.dto';
import { DeliveryPartnerStatusDto } from './dto/delivery-partner-status.dto';
import { ResponseDto } from 'src/shared/response.dto';

const logger = new Logger('OrdersController');

@Controller('orders')
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) { }

  @Post()
  create(@Body() createOrderDto: CreateOrderDto) {
    return this.ordersService.create(createOrderDto);
  }

  @Get()
  findAll(
    @Query('page') page: number,
    @Query('limit') limit: number,
    @Query('store_id') storeId: number,
    @Query() filters,
    @Req() req,
  ) {
    const orgCode = req.headers['org-code'] || '';
    return this.ordersService.findAll(page, limit, filters, storeId, orgCode);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.ordersService.findOne(+id);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() updateOrderDto: UpdateOrderDto) {
    return this.ordersService.update(+id, updateOrderDto);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.ordersService.remove(+id);
  }

  @Post('cart')
  cartSummary(@Body() cartDto: CartDto) {
    return this.ordersService.cartSummary(cartDto);
  }

  @Post('create-invoice')
  @UseGuards(JwtAuthGuard)
  generateInvoice(@Body() generateInvoiceDto: GenerateInvoiceDto, @Req() req) {
    return this.ordersService.generateInvoice(generateInvoiceDto, req.user);
  }

  @Post('return')
  returnInvoice(@Body() returnInvoiceDto: ReturnInvoiceDto) {
    return this.ordersService.returnInvoice(returnInvoiceDto);
  }

  @Post('preparation-time')
  preparationTime(@Body() preparationTimeDto: PreparationTimeDto) {
    return this.ordersService.preparationTime(preparationTimeDto);
  }

  // @Post('webhook/delivery-partner/status')
  // deliveryPartnerStatus(@Body() deliveryPartnerStatusDto: DeliveryPartnerStatusDto) {
  //   return this.ordersService.deliveryPartnerStatus(deliveryPartnerStatusDto);
  // }

  @Post('webhook/delivery-partner/status')
  deliveryPartnerStatus(@Body() deliveryPartnerStatusDto: any) {
    logger.log('Delivery partner Order status : ' + JSON.stringify(deliveryPartnerStatusDto));
    if (deliveryPartnerStatusDto.event === 'order.status_updated') {
      return this.ordersService.deliveryPartnerStatus(deliveryPartnerStatusDto);
    }
    return new ResponseDto(true, 'Delivery partner status updated successfully', 200);
  }

  @Post('webhook/delivery-partner/rider-status')
  deliveryPartnerRiderStatus(@Body() deliveryPartnerStatusDto: any) {
    logger.log('Tazty Rider status : ' + JSON.stringify(deliveryPartnerStatusDto));
    if (deliveryPartnerStatusDto.event === 'rider.assigned') {
      console.log('deliveryPartnerStatusDto.event: ', deliveryPartnerStatusDto.event);
      return this.ordersService.deliveryPartnerRiderStatus(deliveryPartnerStatusDto);
    }
    return new ResponseDto(true, 'Delivery partner status updated successfully', 200);
  }

  @Post('webhook/delivery-partner/location-status')
  deliveryPartnerRiderLocationStatus(@Body() deliveryPartnerStatusDto: any) {
    logger.log('Tazty Rider location status : ' + JSON.stringify(deliveryPartnerStatusDto));
    return new ResponseDto(true, 'Delivery partner status updated successfully', 200);
  }

  @Post('cancel-by-order')
  async cancelInvoiceByOrder(
    @Body() dto: UpdateOrderCancelDto,
  ) {
    return this.ordersService.cancelByOrder(dto);
  }
}
