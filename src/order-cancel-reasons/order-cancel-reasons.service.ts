import { Injectable } from '@nestjs/common';
import { CreateOrderCancelReasonDto } from './dto/create-order-cancel-reason.dto';
import { UpdateOrderCancelReasonDto } from './dto/update-order-cancel-reason.dto';

@Injectable()
export class OrderCancelReasonsService {
  create(createOrderCancelReasonDto: CreateOrderCancelReasonDto) {
    return 'This action adds a new orderCancelReason';
  }

  findAll() {
    return `This action returns all orderCancelReasons`;
  }

  findOne(id: number) {
    return `This action returns a #${id} orderCancelReason`;
  }

  update(id: number, updateOrderCancelReasonDto: UpdateOrderCancelReasonDto) {
    return `This action updates a #${id} orderCancelReason`;
  }

  remove(id: number) {
    return `This action removes a #${id} orderCancelReason`;
  }
}
