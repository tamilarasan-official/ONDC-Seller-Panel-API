import { Injectable } from '@nestjs/common';
import { CreateOrderReturnReasonDto } from './dto/create-order-return-reason.dto';
import { UpdateOrderReturnReasonDto } from './dto/update-order-return-reason.dto';

@Injectable()
export class OrderReturnReasonsService {
  create(createOrderReturnReasonDto: CreateOrderReturnReasonDto) {
    return 'This action adds a new orderReturnReason';
  }

  findAll() {
    return `This action returns all orderReturnReasons`;
  }

  findOne(id: number) {
    return `This action returns a #${id} orderReturnReason`;
  }

  update(id: number, updateOrderReturnReasonDto: UpdateOrderReturnReasonDto) {
    return `This action updates a #${id} orderReturnReason`;
  }

  remove(id: number) {
    return `This action removes a #${id} orderReturnReason`;
  }
}
