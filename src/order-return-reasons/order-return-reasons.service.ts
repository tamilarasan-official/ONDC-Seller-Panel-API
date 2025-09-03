import { Injectable } from '@nestjs/common';
import { CreateOrderReturnReasonDto } from './dto/create-order-return-reason.dto';
import { UpdateOrderReturnReasonDto } from './dto/update-order-return-reason.dto';
import { InjectRepository } from '@nestjs/typeorm';
import { OrderReturnReason } from './entities/order-return-reason.entity';
import { Repository } from 'typeorm';
import { ResponseDto } from 'src/shared/response.dto';

@Injectable()
export class OrderReturnReasonsService {
  constructor(
    @InjectRepository(OrderReturnReason)
    private readonly orderReturnReasonRepository: Repository<OrderReturnReason>,
  ) {}

  async create(createOrderReturnReasonDto: CreateOrderReturnReasonDto) {
    const orderReturnReason = this.orderReturnReasonRepository.create(
      createOrderReturnReasonDto,
    );

    const storedReason =
      this.orderReturnReasonRepository.save(orderReturnReason);

    return new ResponseDto(
      true,
      'Order return reason created successfully',
      201,
      storedReason,
    );
  }

  async findAll() {
    const reasons = await this.orderReturnReasonRepository.find();
    return new ResponseDto(
      true,
      'Order return reasons retrieved successfully',
      200,
      reasons,
    );
  }

  async findOne(id: number) {
    const reason = await this.orderReturnReasonRepository.findOne({
      where: { id },
    });
    if (!reason) {
      return new ResponseDto(false, 'Order return reason not found', 404);
    }
    return new ResponseDto(
      true,
      'Order return reason retrieved successfully',
      200,
      reason,
    );
  }

  async update(
    id: number,
    updateOrderReturnReasonDto: UpdateOrderReturnReasonDto,
  ) {
    const reason = await this.orderReturnReasonRepository.findOne({
      where: { id },
    });
    if (!reason) {
      return new ResponseDto(false, 'Order return reason not found', 404);
    }

    Object.assign(reason, updateOrderReturnReasonDto);
    const updatedReason = await this.orderReturnReasonRepository.save(reason);

    return new ResponseDto(
      true,
      'Order return reason updated successfully',
      200,
      updatedReason,
    );
  }

  async remove(id: number) {
    const reason = await this.orderReturnReasonRepository.findOne({
      where: { id },
    });
    if (!reason) {
      return new ResponseDto(false, 'Order return reason not found', 404);
    }

    await this.orderReturnReasonRepository.remove(reason);
    return new ResponseDto(
      true,
      'Order return reason removed successfully',
      200,
    );
  }
}
