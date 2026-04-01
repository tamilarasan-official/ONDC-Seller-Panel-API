import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CreateOrderCancelReasonDto } from './dto/create-order-cancel-reason.dto';
import { UpdateOrderCancelReasonDto } from './dto/update-order-cancel-reason.dto';
import { InjectRepository } from '@nestjs/typeorm';
import { OrderCancelReason } from './entities/order-cancel-reason.entity';
import { Repository } from 'typeorm';
import { ResponseDto } from 'src/shared/response.dto';
import { firstValueFrom } from 'rxjs';
import { HttpService } from '@nestjs/axios';
import { randomUUID } from 'crypto';
import { OutboundSyncQueueService } from 'src/outbound-sync/outbound-sync.queue.service';
import { OUTBOUND_JOB_TYPE_BUYER_CANCEL_REASON } from 'src/outbound-sync/outbound-sync.types';

@Injectable()
export class OrderCancelReasonsService {
  constructor(
    @InjectRepository(OrderCancelReason)
    private readonly orderCancelReasonRepository: Repository<OrderCancelReason>,
    private readonly httpService: HttpService,
    private readonly outboundSyncQueueService: OutboundSyncQueueService,
    private readonly configService: ConfigService,
  ) {}

  private buyerBaseUrl(): string {
    return (
      this.configService.get<string>('TAZTY_BUYER_API_BASE_URL')?.trim() ||
      process.env.TAZTY_BUYER_API_BASE_URL?.trim() ||
      ''
    );
  }

  private async syncCancelReasonToBuyer(
    method: 'POST' | 'PATCH' | 'DELETE',
    path: string,
    body?: Record<string, unknown>,
  ): Promise<void> {
    const base = this.buyerBaseUrl();
    if (!base) {
      throw new Error('TAZTY_BUYER_API_BASE_URL is not configured');
    }

    if (this.outboundSyncQueueService.isEnabled()) {
      const referenceId = `cr-${method.toLowerCase()}-${randomUUID()}`;
      await this.outboundSyncQueueService.enqueueOutboundJob({
        type: OUTBOUND_JOB_TYPE_BUYER_CANCEL_REASON,
        referenceId,
        target: 'buyer',
        path,
        method,
        buyerSkipApiPrefix: true,
        ...(body !== undefined ? { payload: body } : {}),
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
      });
      return;
    }

    const endpoint = `${base.replace(/\/$/, '')}${path}`;
    const headers = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    };
    const timeout = 10000;

    if (method === 'POST') {
      await firstValueFrom(
        this.httpService.post(endpoint, body ?? {}, {
          headers,
          timeout,
        }),
      );
      return;
    }
    if (method === 'PATCH') {
      await firstValueFrom(
        this.httpService.patch(endpoint, body ?? {}, {
          headers,
          timeout,
        }),
      );
      return;
    }
    await firstValueFrom(
      this.httpService.delete(endpoint, {
        headers,
        timeout,
      }),
    );
  }

  async create(createOrderCancelReasonDto: CreateOrderCancelReasonDto) {
    const orderCancelReason = this.orderCancelReasonRepository.create(
      createOrderCancelReasonDto,
    );

    const storedReason =
      await this.orderCancelReasonRepository.save(orderCancelReason);

    await this.syncCancelReasonToBuyer('POST', '/cancel-reason', {
      ...createOrderCancelReasonDto,
    } as Record<string, unknown>);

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

    await this.syncCancelReasonToBuyer(
      'PATCH',
      `/cancel-reason/${id}`,
      { ...updateOrderCancelReasonDto } as Record<string, unknown>,
    );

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

    await this.orderCancelReasonRepository.delete(id);

    await this.syncCancelReasonToBuyer('DELETE', `/cancel-reason/${id}`);

    return new ResponseDto(
      true,
      'Order cancel reason deleted successfully',
      200,
    );
  }
}
