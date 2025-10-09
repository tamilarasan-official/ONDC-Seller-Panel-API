import { Injectable } from '@nestjs/common';
import { CreateOrderCancelReasonDto } from './dto/create-order-cancel-reason.dto';
import { UpdateOrderCancelReasonDto } from './dto/update-order-cancel-reason.dto';
import { InjectRepository } from '@nestjs/typeorm';
import { OrderCancelReason } from './entities/order-cancel-reason.entity';
import { Repository } from 'typeorm';
import { ResponseDto } from 'src/shared/response.dto';

@Injectable()
export class OrderCancelReasonsService {
  constructor(
    @InjectRepository(OrderCancelReason)
    private readonly orderCancelReasonRepository: Repository<OrderCancelReason>,
  ) {}

  async create(createOrderCancelReasonDto: CreateOrderCancelReasonDto) {
    const orderCancelReason = this.orderCancelReasonRepository.create(
      createOrderCancelReasonDto,
    );

    const storedReason =
      this.orderCancelReasonRepository.save(orderCancelReason);

    return new ResponseDto(
      true,
      'Order cancel reason created successfully',
      201,
      storedReason,
    );
  }

  async findAll() {
    const reasons = await this.orderCancelReasonRepository.find();
    return new ResponseDto(
      true,
      'Order cancel reasons retrieved successfully',
      200,
      reasons,
    );
  }

  async findOne(id: number) {
    const reason = await this.orderCancelReasonRepository.findOne({
      where: { id },
    });
    if (!reason) {
      return new ResponseDto(false, 'Order cancel reason not found', 404);
    }
    return new ResponseDto(
      true,
      'Order cancel reason retrieved successfully',
      200,
      reason,
    );
  }

  async update(
    id: number,
    updateOrderCancelReasonDto: UpdateOrderCancelReasonDto,
  ) {
    const reason = await this.orderCancelReasonRepository.findOne({
      where: { id },
    });
    if (!reason) {
      return new ResponseDto(false, 'Order cancel reason not found', 404);
    }

    Object.assign(reason, updateOrderCancelReasonDto);
    const updatedReason = await this.orderCancelReasonRepository.save(reason);

    return new ResponseDto(
      true,
      'Order cancel reason updated successfully',
      200,
      updatedReason,
    );
  }

  async remove(id: number) {
    const reason = await this.orderCancelReasonRepository.findOne({
      where: { id },
    });
    if (!reason) {
      return new ResponseDto(false, 'Order cancel reason not found', 404);
    }

    this.orderCancelReasonRepository.delete(id);

    return new ResponseDto(
      true,
      'Order cancel reason deleted successfully',
      200,
    );
  }
}
