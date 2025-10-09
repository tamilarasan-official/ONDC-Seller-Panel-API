import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
} from '@nestjs/common';
import { OrderCancelReasonsService } from './order-cancel-reasons.service';
import { CreateOrderCancelReasonDto } from './dto/create-order-cancel-reason.dto';
import { UpdateOrderCancelReasonDto } from './dto/update-order-cancel-reason.dto';

@Controller('order-cancel-reasons')
export class OrderCancelReasonsController {
  constructor(
    private readonly orderCancelReasonsService: OrderCancelReasonsService,
  ) {}

  @Post()
  create(@Body() createOrderCancelReasonDto: CreateOrderCancelReasonDto) {
    return this.orderCancelReasonsService.create(createOrderCancelReasonDto);
  }

  @Get()
  findAll() {
    return this.orderCancelReasonsService.findAll();
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.orderCancelReasonsService.findOne(+id);
  }

  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body() updateOrderCancelReasonDto: UpdateOrderCancelReasonDto,
  ) {
    return this.orderCancelReasonsService.update(
      +id,
      updateOrderCancelReasonDto,
    );
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.orderCancelReasonsService.remove(+id);
  }
}
