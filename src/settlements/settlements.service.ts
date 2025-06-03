import { Injectable } from '@nestjs/common';
import { CreateSettlementDto } from './dto/create-settlement.dto';
import { UpdateSettlementDto } from './dto/update-settlement.dto';
import { InjectRepository } from '@nestjs/typeorm';
import { Settlement } from './entities/settlement.entity';
import { Repository } from 'typeorm';
import { Order } from 'src/orders/entities/order.entity';
import { Store } from 'src/stores/entities/store.entity';
import { ResponseDto } from 'src/shared/response.dto';

@Injectable()
export class SettlementsService {
  constructor(
    @InjectRepository(Settlement)
    private readonly settlementRepository: Repository<Settlement>,

    @InjectRepository(Order)
    private readonly orderRepository: Repository<Order>,

    @InjectRepository(Store)
    private readonly storeRepository: Repository<Store>,
  ) {}
  async create(createSettlementDto: CreateSettlementDto) {
    const store = await this.storeRepository.findOne({
      where: {
        id: createSettlementDto.store_id,
      },
    });

    if (!store) {
      throw new ResponseDto(false, 'Store not found', 404);
    }

    const order = await this.orderRepository.findOne({
      where: {
        id: createSettlementDto.order_id,
      },
    });

    if (!order) {
      throw new ResponseDto(false, 'Order not found', 404);
    }

    const { store_id, order_id, ...settlementData } = createSettlementDto;
    const settlement = this.settlementRepository.create({
      ...settlementData,
      store,
      order,
    });

    await this.settlementRepository.save(settlement);

    return new ResponseDto(
      true,
      'Settlement created successfully',
      201,
      settlement,
    );
  }

  async findAll(page: number = 1, limit: number = 10) {
    const [settlements, total] = await this.settlementRepository.findAndCount({
      relations: ['store', 'order'],
      skip: (page - 1) * limit,
      take: limit,
      order: {
        id: 'DESC',
      },
    });

    if (!settlements.length) {
      return new ResponseDto(true, 'No settlements found', 200, []);
    }

    return new ResponseDto(true, 'Settlements retrieved successfully', 200, {
      settlements,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    });
  }

  async findOne(id: number) {
    const settlement = await this.settlementRepository.findOne({
      where: {
        id,
      },
    });

    if (!settlement) {
      throw new ResponseDto(false, 'Settlement not found', 404);
    }

    return new ResponseDto(
      true,
      'Settlement retrieved successfully',
      200,
      settlement,
    );
  }

  async update(id: number, updateSettlementDto: UpdateSettlementDto) {
    const settlement = await this.settlementRepository.findOne({
      where: {
        id,
      },
    });

    if (!settlement) {
      throw new ResponseDto(false, 'Settlement not found', 404);
    }

    await this.settlementRepository.update(id, updateSettlementDto);

    return new ResponseDto(
      true,
      'Settlement updated successfully',
      200,
      updateSettlementDto,
    );
  }

}
