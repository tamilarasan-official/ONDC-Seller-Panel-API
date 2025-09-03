import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
} from '@nestjs/common';
import { OrderReturnReasonsService } from './order-return-reasons.service';
import { CreateOrderReturnReasonDto } from './dto/create-order-return-reason.dto';
import { UpdateOrderReturnReasonDto } from './dto/update-order-return-reason.dto';

@Controller('order-return-reasons')
export class OrderReturnReasonsController {
  constructor(
    private readonly orderReturnReasonsService: OrderReturnReasonsService,
  ) {}

  @Post()
  async create(@Body() createOrderReturnReasonDto: CreateOrderReturnReasonDto) {
    return this.orderReturnReasonsService.create(createOrderReturnReasonDto);
  }

  @Get()
  async findAll() {
    return this.orderReturnReasonsService.findAll();
  }

  @Get(':id')
  async findOne(@Param('id') id: string) {
    return this.orderReturnReasonsService.findOne(+id);
  }

  @Patch(':id')
  async update(
    @Param('id') id: string,
    @Body() updateOrderReturnReasonDto: UpdateOrderReturnReasonDto,
  ) {
    return this.orderReturnReasonsService.update(
      +id,
      updateOrderReturnReasonDto,
    );
  }

  @Delete(':id')
  async remove(@Param('id') id: string) {
    return this.orderReturnReasonsService.remove(+id);
  }
}
