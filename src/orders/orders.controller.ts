import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  Query,
} from '@nestjs/common';
import { OrdersService } from './orders.service';
import { CreateOrderDto } from './dto/create-order.dto';
import { PreparationTimeDto, UpdateOrderDto } from './dto/update-order.dto';
import { CartDto } from './dto/cart.dto';
import {
  GenerateInvoiceDto,
  ReturnInvoiceDto,
} from './dto/generate-invoice.dto';
import { DeliveryPartnerStatusDto } from './dto/delivery-partner-status.dto';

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
  ) {
    return this.ordersService.findAll(page, limit, filters, storeId);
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
  generateInvoice(@Body() generateInvoiceDto: GenerateInvoiceDto) {
    return this.ordersService.generateInvoice(generateInvoiceDto);
  }

  @Post('return')
  returnInvoice(@Body() returnInvoiceDto: ReturnInvoiceDto) {
    return this.ordersService.returnInvoice(returnInvoiceDto);
  }

  @Post('preparation-time')
  preparationTime(@Body() preparationTimeDto: PreparationTimeDto) {
    return this.ordersService.preparationTime(preparationTimeDto);
  }

  @Post('webhook/delivery-partner/status')
  deliveryPartnerStatus(@Body() deliveryPartnerStatusDto: DeliveryPartnerStatusDto) {
    return this.ordersService.deliveryPartnerStatus(deliveryPartnerStatusDto);
  }

}
