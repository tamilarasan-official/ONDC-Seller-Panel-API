import { Inject, Injectable } from '@nestjs/common';
import { CreateInvoiceDto } from './dto/create-invoice.dto';
import { UpdateInvoiceDto } from './dto/update-invoice.dto';
import { InjectRepository } from '@nestjs/typeorm';
import { Order } from 'src/orders/entities/order.entity';
import { Invoice } from './entities/invoice.entity';
import { Repository } from 'typeorm';
import { InvoiceItem } from './entities/invoice-item.entity';
import { OrderDetail } from 'src/orders/entities/order-detail.entity';
import { OrderCancelReason } from 'src/order-cancel-reasons/entities/order-cancel-reason.entity';
import { OrderReturnReason } from 'src/order-return-reasons/entities/order-return-reason.entity';
import { ResponseDto } from 'src/shared/response.dto';

@Injectable()
export class InvoicesService {
  constructor(
    @InjectRepository(Order)
    private readonly orderRepository: Repository<Order>,

    @InjectRepository(OrderDetail)
    private readonly orderDetailRepository: Repository<OrderDetail>,

    @InjectRepository(Invoice)
    private readonly invoiceRepository: Repository<Invoice>,

    @InjectRepository(InvoiceItem)
    private readonly invoiceItemRepository: Repository<InvoiceItem>,

    @InjectRepository(OrderCancelReason)
    private readonly orderCancelReasonRepository: Repository<OrderCancelReason>,

    @InjectRepository(OrderReturnReason)
    private readonly orderReturnReasonRepository: Repository<OrderReturnReason>,
  ) {}

  async generate(createInvoiceDto: CreateInvoiceDto) {
    let reason: OrderCancelReason | OrderReturnReason | null = null;
    
    if (createInvoiceDto.type === 'cancelled') {
      reason = await this.orderCancelReasonRepository.findOne({
        where: { id: createInvoiceDto.reason_id },
      });
    } 
    
    if (createInvoiceDto.type === 'returned') {
      reason = await this.orderReturnReasonRepository.findOne({
        where: { id: createInvoiceDto.reason_id },
      });
    }

    if (!reason) {
      throw new ResponseDto(false, 'Invalid reason', 400);
    }

    const order = await this.orderRepository.findOne({
      where: { id: createInvoiceDto.order_id },
      relations: ['order_details'],
    });

    if (!order) {
      throw new ResponseDto(false, 'Order not found', 404);
    }

   

    // await this.invoiceRepository.save(invoice);
    return new ResponseDto(true, 'Invoice generated successfully', 201, []);

  }
}
