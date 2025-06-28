import axios from 'axios'
import { forwardRef, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Order } from 'src/orders/entities/order.entity';
import { Invoice } from './entities/invoice.entity';
import { Repository, DataSource, In } from 'typeorm';
import { InvoiceItem } from './entities/invoice-item.entity';
import { OrderItem } from 'src/orders/entities/order-item.entity';
import { OrderCancelReason } from 'src/order-cancel-reasons/entities/order-cancel-reason.entity';
import { OrderReturnReason } from 'src/order-return-reasons/entities/order-return-reason.entity';
import { ResponseDto } from 'src/shared/response.dto';
import {
  GenerateInvoiceDto,
  ReturnInvoiceDto,
} from 'src/orders/dto/generate-invoice.dto';
import { DtoFactory } from 'src/shared/mappers/factory.util';
import { UpdateInvoiceStatusDto } from './dto/update-invoice-status.dto';
import { OrdersService } from 'src/orders/orders.service';
import { Product } from 'src/products/entities/product.entity';
import { CreateLogisticDto } from './dto/create-invoice.dto';
@Injectable()
export class InvoicesService {
  constructor(
    @InjectRepository(Order)
    private readonly orderRepository: Repository<Order>,

    @InjectRepository(OrderItem)
    private readonly orderItemRepository: Repository<OrderItem>,

    @InjectRepository(Invoice)
    private readonly invoiceRepository: Repository<Invoice>,

    @InjectRepository(InvoiceItem)
    private readonly invoiceItemRepository: Repository<InvoiceItem>,

    @InjectRepository(OrderCancelReason)
    private readonly orderCancelReasonRepository: Repository<OrderCancelReason>,

    @InjectRepository(OrderReturnReason)
    private readonly orderReturnReasonRepository: Repository<OrderReturnReason>,

    private readonly dataSource: DataSource,

    @Inject(forwardRef(() => OrdersService))
    private readonly orderService: OrdersService,

    @InjectRepository(Product)
    private readonly productRepository: Repository<Product>,
  ) { }

  async generate(generateInvoiceDto: GenerateInvoiceDto) {
    const { order_id, items, cancel_reason_id, type } = generateInvoiceDto;

    const order = await this.orderRepository.findOne({
      where: { id: order_id },
      relations: ['order_items'],
    });

    if (!order) {
      throw new ResponseDto(false, 'Order not found', 404, []);
    }

    const existingInvoices = await this.invoiceRepository.find({
      where: { order: { id: order.id }, type: In(['bill', 'cancel']) },
      relations: ['invoice_items', 'invoice_items.order_item'],
    });

    for (const item of items) {
      const orderItem = order.order_items.find(
        (detail) => detail.id === item.item_id,
      );
      if (!orderItem) {
        return new ResponseDto(false, `Invalid Item: ${item.item_id}`, 404, []);
      }

      const product = await this.productRepository.findOne({
        where: { id: item.product_id },
      });

      if (!product) {
        throw new ResponseDto(
          false,
          `Product with id ${item.product_id} not found`,
          404,
        );
      }

      if (type === 'cancel') {
        if (!product.is_cancellable) {
          throw new ResponseDto(
            false,
            `Product with id ${item.product_id} is not cancellable`,
            400,
          );
        }
      }

      const totalInvoicedQuantity = existingInvoices.reduce((sum, invoice) => {
        const invoiceItem = invoice.invoice_items.find(
          (invItem) => invItem.order_item.id === item.item_id,
        );
        return sum + (invoiceItem ? invoiceItem.quantity : 0);
      }, 0);
      if (item.quantity + totalInvoicedQuantity > orderItem.quantity) {
        throw new ResponseDto(
          false,
          `Total quantity for item ${item.item_id} exceeds available quantity`,
          400,
          [],
        );
      }
    }

    try {
      await this.dataSource.transaction(async (manager) => {
        const invoiceRepo = manager.getRepository(Invoice);
        const invoiceItemRepo = manager.getRepository(InvoiceItem);
        const orderItemRepo = manager.getRepository(OrderItem);

        const invoice = invoiceRepo.create();
        invoice.order = order;
        invoice.type = type;

        if (type === 'cancel') {
          invoice.status = 'cancelled';
          if (!cancel_reason_id) {
            throw new ResponseDto(false, 'Cancel reason is required', 400);
          }
          const cancelReason = await manager
            .getRepository(OrderCancelReason)
            .findOne({
              where: { id: cancel_reason_id },
            });
          if (!cancelReason) {
            throw new ResponseDto(false, 'Invalid cancel reason', 404);
          }
          invoice.cancel_reason = cancelReason;
        } else {
          invoice.status = 'billed';
        }

        const savedInvoice = await invoiceRepo.save(invoice);

        for (const item of items) {
          const orderItem = await orderItemRepo.findOne({
            where: { id: item.item_id },
          });

          if (!orderItem) {
            throw new ResponseDto(
              false,
              `Order item not found for item_id: ${item.item_id}`,
              404,
            );
          }

          const invoiceItem = invoiceItemRepo.create({
            quantity: item.quantity,
            order_item: orderItem,
            invoice: savedInvoice,
          });

          await invoiceItemRepo.save(invoiceItem);
        }
      });

      return new ResponseDto(true, 'Invoice generated successfully', 201, []);
    } catch (err) {
      return new ResponseDto(
        false,
        err.message || 'Invoice generation failed',
        400,
        [],
      );
    }
  }

  async create(createLogisticDto: CreateLogisticDto) {
    const { invoiceId, shippingDirection } = createLogisticDto;

    const invoice = await this.invoiceRepository.findOne({
      where: { id: invoiceId },
      relations: [
        'order',
        'order.customer',
        'order.customer.billing_address',
        'invoice_items',
        'invoice_items.order_item',
        'invoice_items.order_item.product'
      ],
    });

    if (!invoice) {
      throw new NotFoundException(`Invoice with id ${invoiceId} not found`);
    }

    const order = invoice.order;
    const storeData = (order.store_data as any)?.address?.pincode;
    const customerPincode = order.customer?.billing_address?.pincode;

    const isForward = shippingDirection === 'FORWARD';
    const pickupPincode = isForward ? storeData : customerPincode;
    const dropPincode = isForward ? customerPincode : storeData;

    const { summary } = await DtoFactory.itemPriceCalculation(invoice.invoice_items);
    const totalAmount = summary.total.toFixed(2);

    const unit = createLogisticDto.weight.unit?.toLowerCase();
    let weightInGrams = 0;

    if (unit === 'kg') {
      weightInGrams = createLogisticDto.weight.value * 1000;
    }
    if (unit === 'g' || unit === 'gram' || unit === 'grams') {
      weightInGrams = createLogisticDto.weight.value;
    }

    const params = {
      shippingDirection: 'FORWARD',
      pickupPincode,
      dropPincode,
      length: createLogisticDto.dimensions.length,
      width: createLogisticDto.dimensions.width,
      height: createLogisticDto.dimensions.height,
      weight: weightInGrams,
      paymentType: createLogisticDto.paymentType,
      invoiceAmount: totalAmount,
    };

    const url = 'http://172.235.25.246/logistics/public/goswift/shipments/calculate-rate';

    try {
      const response = await axios.post(url, params);

      return {
        message: 'Logistic data fetched successfully',
        data: response.data,
      };
    } catch (error) {
      console.error('Error calling logistics API:', error.response?.data || error.message);
      throw new Error('Failed to fetch logistics rate');
    }
  }

  async findAll(page: number, limit: number, type: string, store_id: number) {
    let whereCondition: any = {};
    switch (type) {
      case 'return':
        whereCondition.type = 'return';
        break;
      case 'bill':
        whereCondition.type = In(['bill', 'cancel']);
        break;
      case 'cancel':
        whereCondition.type = 'cancel';
        break;
    }

    if (store_id) {
      whereCondition.order = { store: { id: store_id } };
    }

    const [invoices, total] = await this.invoiceRepository.findAndCount({
      where: whereCondition,
      relations: [
        'order',
        'invoice_items',
        'invoice_items.order_item',
        'invoice_items.order_item.product',
        'order.customer',
        'order.store',
      ],
      order: { id: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });

    if (invoices.length === 0) {
      return new ResponseDto(false, 'No invoices found', 404, []);
    }

    const result = await DtoFactory.invoiceListDtoArray(invoices);

    return new ResponseDto(true, 'Invoices retrieved successfully', 200, {
      invoice: result,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    });
  }

  async findOne(id: number) {
    const invoice = await this.invoiceRepository.findOne({
      where: { id },
      relations: [
        'order',
        'invoice_items',
        'invoice_items.order_item',
        'invoice_items.order_item.product',
        'cancel_reason',
        'invoice_items.return_reason',
        'order.customer',
        'order.shipping_address',
      ],
    });

    if (!invoice) {
      return new ResponseDto(false, 'Invoice not found', 404);
    }

    const result = await DtoFactory.invoiceDto(invoice);

    return new ResponseDto(true, 'Invoice retrieved successfully', 200, result);
  }

  async updateStatus(
    id: number,
    updateInvoiceStatusDto: UpdateInvoiceStatusDto,
  ) {
    const invoice = await this.invoiceRepository.findOne({
      where: { id },
      relations: [
        'order',
        'invoice_items',
        'invoice_items.order_item',
        'order.order_items',
        'order.invoices',
        'order.invoices.invoice_items',
      ],
    });

    if (!invoice) {
      return new ResponseDto(false, 'Invoice not found', 404);
    }

    const normalStatusFlow = [
      'billed',
      'packed',
      'agent-assigned',
      'picked',
      'out-of-delivery',
      'delivered',
      'cancelled',
    ];

    const returnStatusFlow = [
      'created',
      'approved',
      'return-picked',
      'return-pick-failed',
      'return-delivered',
      'rejected',
      'liquidated',
    ];

    const currentStatus = invoice.status;
    const newStatus = updateInvoiceStatusDto.status;

    if (normalStatusFlow.includes(currentStatus)) {
      if (!normalStatusFlow.includes(newStatus)) {
        return new ResponseDto(
          false,
          'Provided status invalid for normal invoice',
          400,
        );
      }
      const currentIndex = normalStatusFlow.indexOf(currentStatus);
      const newIndex = normalStatusFlow.indexOf(newStatus);

      if (['cancelled', 'delivered'].includes(currentStatus)) {
        return new ResponseDto(false, 'Invoice already in final status', 400);
      }
      if (newIndex < currentIndex) {
        return new ResponseDto(false, 'Cannot move to a previous status', 400);
      }
    } else if (returnStatusFlow.includes(currentStatus)) {
      if (!returnStatusFlow.includes(newStatus)) {
        return new ResponseDto(
          false,
          'Provided status invalid for return invoice',
          400,
        );
      }
      const currentIndex = returnStatusFlow.indexOf(currentStatus);
      const newIndex = returnStatusFlow.indexOf(newStatus);

      if (
        ['rejected', 'liquidated', 'return-delivered'].includes(currentStatus)
      ) {
        return new ResponseDto(
          false,
          'Return invoice already in final status',
          400,
        );
      }
      if (newIndex < currentIndex) {
        return new ResponseDto(
          false,
          'Cannot move to a previous return status',
          400,
        );
      }
    } else {
      return new ResponseDto(false, 'Current invoice status invalid', 400);
    }

    invoice.status = newStatus;
    await this.invoiceRepository.save(invoice);

    const order = await this.orderService.updateOrderStatus(invoice.order.id);

    if (!order) {
      throw new Error(`Error updating order status`);
    }

    return new ResponseDto(true, 'Invoice Status updated successfully', 200);
  }

  async returnInvoice(returnInvoiceDto: ReturnInvoiceDto) {
    const { order_id, items, is_from_buyer, external_reference_value } =
      returnInvoiceDto;

    const order = await this.orderRepository.findOne({
      where: { id: order_id },
      relations: [
        'order_items',
        'invoices',
        'invoices.invoice_items',
        'invoices.invoice_items.order_item',
        'invoices.invoice_items.order_item.product',
      ],
    });

    if (!order) {
      throw new ResponseDto(false, `Order not found`, 404);
    }

    // Get billed invoices
    const billedInvoices = order.invoices.filter((inv) => inv.type === 'bill');

    // Calculate total billed quantities per product
    const billedQuantities = new Map<number, number>();
    billedInvoices.forEach((inv) => {
      inv.invoice_items.forEach((item) => {
        const productId = item.order_item.product.id;
        billedQuantities.set(
          productId,
          (billedQuantities.get(productId) || 0) + item.quantity,
        );
      });
    });

    // Validate return quantities and check if products are returnable
    for (const item of items) {
      const product = await this.productRepository.findOne({
        where: { id: item.product_id },
      });

      if (!product) {
        throw new ResponseDto(
          false,
          `Product with id ${item.product_id} not found`,
          404,
        );
      }

      if (!product.is_returnable) {
        throw new ResponseDto(
          false,
          `Product ${product.name || item.product_id} is not returnable`,
          400,
        );
      }

      const billedQty = billedQuantities.get(item.product_id) || 0;
      if (item.quantity > billedQty) {
        throw new ResponseDto(
          false,
          `Return quantity (${item.quantity}) for product ${item.product_id} exceeds billed quantity (${billedQty})`,
          400,
        );
      }
    }

    const invoice = this.invoiceRepository.create({
      order,
      is_from_buyer,
      external_reference_value,
      type: 'return',
      status: 'created',
    });

    const savedInvoice = await this.invoiceRepository.save(invoice);

    for (const item of items) {
      const product = await this.productRepository.findOne({
        where: {
          id: item.product_id,
        },
      });

      if (!product) {
        throw new ResponseDto(false, 'Product not found', 404);
      }

      const orderItem = await this.orderItemRepository.findOne({
        where: {
          order: { id: order.id },
          product: { id: product.id },
        },
        relations: ['order', 'product'],
      });

      if (!orderItem) {
        throw new ResponseDto(false, `Order item not found`, 404);
      }

      const returnReason = await this.orderReturnReasonRepository.findOne({
        where: {
          code: item.return_reason,
        },
      });

      if (!returnReason) {
        throw new ResponseDto(false, `Invalid return reason`, 404);
      }

      const invoiceItem = this.invoiceItemRepository.create({
        invoice: savedInvoice,
        order_item: orderItem,
        quantity: item.quantity,
        ttl_approval: item.ttl_approval,
        ttl_reverseqc: item.ttl_reverseqc,
        return_image: item.return_image,
        return_reason: returnReason,
      });

      await this.invoiceItemRepository.save(invoiceItem);
    }

    return new ResponseDto(true, 'Invoice generated successfully', 201, []);
  }
}
