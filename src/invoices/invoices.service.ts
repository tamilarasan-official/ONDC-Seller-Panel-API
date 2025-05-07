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
import { GenerateInvoiceDto } from 'src/orders/dto/generate-invoice.dto';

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

  async generate(generateInvoiceDto: GenerateInvoiceDto) {
    const { order_id, items, cancel_reason_id, cancel_entire_order, type } =
      generateInvoiceDto;

    const order = await this.orderRepository.findOne({
      where: { id: order_id },
      relations: ['order_details'],
    });

    if (!order) {
      return new ResponseDto(false, 'Order not found', 404, []);
    }

    const existingInvoices = await this.invoiceRepository.find({
      where: { order: { id: order.id } },
      relations: ['invoice_items', 'invoice_items.order_item'],
    });

    for (const item of items) {
      const orderDetail = order.order_details.find(
        (detail) =>
          detail.id === item.item_id
      );

      if (!orderDetail) {
        return new ResponseDto(false, 'Invalid Item', 404, []);
      }

      const totalInvoicedQuantity = existingInvoices.reduce((sum, invoice) => {
        const invoiceItem = invoice.invoice_items.find(
          (invItem) => invItem.order_item.id === item.item_id,
        );
        return sum + (invoiceItem ? invoiceItem.quantity : 0);
      }, 0);

      if (item.quantity + totalInvoicedQuantity > orderDetail.quantity) {
        return new ResponseDto(
          false,
          `Total quantity for item ${item.item_id} exceeds available quantity`,
          400,
          [],
        );
      }
    }

    const invoice = this.invoiceRepository.create();

    if (type === 'cancel') {
      invoice.status = 'cancelled';
      invoice.type = type;

      const cancelReason = await this.orderCancelReasonRepository.findOne({
        where: { id: cancel_reason_id },
      });

      if (!cancelReason) {
        return new ResponseDto(false, 'Invalid reason', 404, []);
      }

      invoice.cancel_reason = cancelReason;
    } else {

      invoice.status = 'billed';
      invoice.type = type;
      
    }

    invoice.order = order;

    this.invoiceRepository.save(invoice).then(async (savedInvoice) => {
      for (const item of items) {
        const invoiceItem = this.invoiceItemRepository.create();
        const orderItem = await this.orderDetailRepository.findOne({
          where: {
            id: item.item_id,
            order: { id: order.id },
            product: { id: item.product_id },
          },
        });

        if (!orderItem) {
          return new ResponseDto(false, 'Invalid Item', 404, []);
        }

        invoiceItem.quantity = item.quantity;
        invoiceItem.order_item = orderItem;
        invoiceItem.invoice = savedInvoice;
        await this.invoiceItemRepository.save(invoiceItem);
      }
    });

    return new ResponseDto(true, 'Invoice generated successfully', 201, []);
  }
}
