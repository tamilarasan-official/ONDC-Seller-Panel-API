import { ConfigService } from '@nestjs/config';
import * as fs from 'fs';
import * as path from 'path';
import { v4 as uuidv4 } from 'uuid';
import { toWords } from 'number-to-words';
import { format } from 'date-fns';
import {
  forwardRef,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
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
import {
  CreateLogisticDto,
  CreateShipmentDimensionsDto,
} from './dto/create-invoice.dto';
import { postToLogistics } from 'src/shared/utils/util';
import { ProductVariant } from 'src/products/entities/product-variants.entity';
import { ProductAddon } from 'src/products/entities/product-addon.entity';
import { FilterDto } from 'src/filters/dto/create-filter.dto';
import { PdfService,InvoiceData } from 'src/shared/utils/pdf.service';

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

    @InjectRepository(ProductVariant)
    private readonly productVariantRepository: Repository<ProductVariant>,

    @InjectRepository(ProductAddon)
    private readonly productAddonRepository: Repository<ProductAddon>,

    private readonly configService: ConfigService,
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

      const { product, variant, addon } = await this.fetchProduct(
        String(item.product_id),
      );

      if (type === 'cancel') {
        if (!orderItem.is_cancellable) {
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

        if(order.preparation_time) {
          invoice.preparation_time = order.preparation_time;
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

  async calculateRate(createLogisticDto: CreateLogisticDto) {
    const { invoice_id, shipping_direction } = createLogisticDto;

    const invoice = await this.invoiceRepository.findOne({
      where: { id: invoice_id },
      relations: [
        'order',
        'order.shipping_address',
        'invoice_items',
        'invoice_items.order_item',
        'invoice_items.order_item.product',
      ],
    });

    if (!invoice) {
      throw new NotFoundException(`Invoice with id ${invoice_id} not found`);
    }

    const order = invoice.order;
    const storeData = (order.store_data as any)?.address?.pincode;
    const customerPincode = order.shipping_address?.pincode;

    const isForward = shipping_direction === 'FORWARD';
    const pickupPincode = isForward ? storeData : customerPincode;
    const dropPincode = isForward ? customerPincode : storeData;

    const { summary } = await DtoFactory.itemPriceCalculation(
      invoice.invoice_items,
    );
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
      paymentType: 'Prepaid',
      invoiceAmount: totalAmount,
    };

    const response = await postToLogistics(
      'goswift/shipments/calculate-rate',
      params,
    );

    return {
      message: 'Logistic data fetched successfully',
      data: response.data,
    };
  }

  async createShipment(
    createShipmentDimensionsDto: CreateShipmentDimensionsDto,
  ) {
    const invoiceId = createShipmentDimensionsDto.invoice_id;

    const now = new Date();
    const timestamp = now
      .toISOString()
      .replace(/[-:.TZ]/g, '')
      .slice(0, 14);

    const invoice = await this.invoiceRepository
      .createQueryBuilder('invoice')
      .leftJoinAndSelect('invoice.invoice_items', 'invoiceItem')
      .leftJoinAndSelect('invoiceItem.order_item', 'orderItem')
      .leftJoinAndSelect('orderItem.product', 'product')
      .leftJoinAndSelect('invoice.order', 'order')
      .leftJoinAndSelect('order.customer', 'customer')
      .leftJoinAndSelect('order.shipping_address', 'shippingAddress')
      .leftJoinAndSelect('order.store', 'store')
      .leftJoinAndSelect('store.category', 'category')
      .leftJoinAndSelect('store.address', 'storeAddress')
      .where('invoice.id = :invoiceId', { invoiceId })
      .getOne();

    if (!invoice) throw new Error('Invoice not found');

    const { summary, items } = await DtoFactory.itemPriceCalculation(
      invoice.invoice_items,
    );

    const productDescList = items.map(
      (item) => `${item.name} - ${item.quantity} pcs`,
    );
    const productsDescription = productDescList.join(', ');

    const store = invoice.order.store;
    const storeAddress = store.address;
    const customer = invoice.order.customer;
    const shippingAddress = invoice.order.shipping_address;

    const isReturn = invoice.type === 'return';

    const returnReasons = invoice.invoice_items
      .map((item) => item.return_reason)
      .filter(Boolean);
    const combinedReturnReason = returnReasons.join('; ');

    let payload: any = {
      sellerName: store.name,
      seller_address: `${storeAddress.address1}, ${storeAddress.address2}, ${storeAddress.address3}, ${storeAddress.city}, ${storeAddress.state} - ${storeAddress.pincode}`,
      seller_gst_tin: store.gst_no,

      order_number: `${invoice.order.id}-${timestamp}`,
      invoice_number: invoice.id.toString(),
      invoice_date: invoice.created_at.toISOString().split('T')[0],

      products_desc: productsDescription,
      payment_mode: isReturn
        ? 'Prepaid'
        : invoice.order.payment_method === 'COD'
          ? 'COD'
          : 'Prepaid',
      category_of_goods: store.category?.name || 'General',

      consignee_name: customer.name,
      consignee_gst_amount: Number(summary.total_tax),
      total_amount: Number(summary.total),
      tax_value: Number(summary.total_tax),
      taxable_amount: Number(summary.sub_total),
      commodity_value: Number(summary.sub_total).toFixed(2),

      cod_amount: isReturn
        ? 0
        : invoice.order.payment_method === 'COD'
          ? Number(summary.total)
          : 0,
      quantity: items.reduce((sum, item) => sum + item.quantity, 0),

      weight: createShipmentDimensionsDto.weight,
      length: createShipmentDimensionsDto.length,
      height: createShipmentDimensionsDto.height,
      width: createShipmentDimensionsDto.width,
    };

    if (!isReturn) {
      payload = {
        ...payload,
        drop_location: {
          name: customer.name,
          phone: Number(customer.phone),
          address: `${shippingAddress.address1}, ${shippingAddress.address2}, ${shippingAddress.address3}, ${shippingAddress.city}, ${shippingAddress.state} - ${shippingAddress.pincode}`,
          city: shippingAddress.city,
          state: shippingAddress.state,
          country: 'India',
          pin: Number(shippingAddress.pincode),
        },
      };
    }

    payload = {
      ...payload,
      pickup_location: {
        name: store.name,
        phone: storeAddress.phone_number,
        address: `${storeAddress.address1}, ${storeAddress.address2}, ${storeAddress.address3}, ${storeAddress.city}, ${storeAddress.state} - ${storeAddress.pincode}`,
        city: storeAddress.city,
        state: storeAddress.state,
        country: storeAddress.country,
        pin: Number(storeAddress.pincode),
      },
    };

    if (isReturn) {
      payload = {
        ...payload,
        return_reason: combinedReturnReason,
        return_location: {
          name: store.name,
          phone: Number(storeAddress.phone_number),
          address: `${storeAddress.address1}, ${storeAddress.address2}, ${storeAddress.city}, ${storeAddress.state} - ${storeAddress.pincode}`,
          city: storeAddress.city,
          state: storeAddress.state,
          country: storeAddress.country,
          pin: Number(storeAddress.pincode),
        },
      };
    }

    if (invoice.status === 'packed')
      throw new ResponseDto(false, 'Shipment created already', 412);

    const env: any = this.configService.get<string>('NODE_ENV')?.toLowerCase();

    if (!['prod'].includes(env)) {
      const dummyResponse = {
        isSelfWbn: true,
        remark: 'Successfully created shipment',
        tracking_id: '510697FH6F783904',
        status: true,
        barcodes: {
          wbn: '29612821930704',
          order: '168-20250701094712',
        },
        vendor: 'DELHIVERY',
      };

      invoice.tracking_id = dummyResponse.tracking_id;
      invoice.status = 'packed';
      await this.invoiceRepository.save(invoice);

      return dummyResponse;
    }

    const response = await postToLogistics('goswift/shipments', payload);
    invoice.tracking_id = response.data.tracking_id;
    invoice.status = 'packed';
    await this.invoiceRepository.save(invoice);

    return response.data;
  }

  async getTrackingDetails(invoiceId: number): Promise<string> {
    const invoice = await this.invoiceRepository.findOne({
      where: { id: invoiceId },
      select: ['id', 'tracking_id'],
    });

    if (!invoice) {
      throw new NotFoundException(`Invoice with ID ${invoiceId} not found`);
    }

    if (!invoice.tracking_id) {
      throw new NotFoundException(`No tracking ID for invoice ${invoiceId}`);
    }

    const env: any = this.configService.get<string>('NODE_ENV')?.toLowerCase();

    let response: Buffer;

    if (!['prod'].includes(env)) {
      const dummyPath = path.join(
        __dirname,
        '..',
        '..',
        '..',
        'uploads',
        'packing-labels',
        'c81d0b67-6696-4bd9-a17e-d4c4c66c80db.pdf',
      );
      if (!fs.existsSync(dummyPath)) {
        throw new NotFoundException('File not found in assets directory');
      }
      response = fs.readFileSync(dummyPath);
    } else {
      const realResponse = await postToLogistics(
        'goswift/shipments/packing-label',
        {
          ids: [invoice.tracking_id],
        },
        true,
      );

      if (!realResponse || !Buffer.isBuffer(realResponse)) {
        throw new NotFoundException('Invalid response from logistics API');
      }

      response = realResponse;
    }

    const fileName = `${uuidv4()}.pdf`;
    const uploadDir = path.join(
      __dirname,
      '..',
      '..',
      'uploads',
      'packing-labels',
    );

    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }

    const filePath = path.join(uploadDir, fileName);
    fs.writeFileSync(filePath, response);

    return filePath;
  }

  async createCancelShipment(invoiceId: number): Promise<any> {
    const invoice = await this.invoiceRepository.findOne({
      where: { id: invoiceId },
      select: ['id', 'tracking_id'],
    });

    if (!invoice) {
      throw new NotFoundException(`Invoice with ID ${invoiceId} not found`);
    }

    if (!invoice.tracking_id) {
      throw new NotFoundException(
        `No tracking ID found for invoice ${invoiceId}`,
      );
    }

    const env: any = this.configService.get<string>('NODE_ENV')?.toLowerCase();

    let cancelResponse: any;

    if (!['prod'].includes(env)) {
      cancelResponse = {
        tracking_id: invoice.tracking_id,
        status: 'cancelled',
        cancelled_at: new Date().toISOString(),
        message: 'Shipment cancelled successfully',
      };
    } else {
      cancelResponse = await postToLogistics(
        `goswift/shipments/${invoice.tracking_id}/cancel`,
      );
    }

    return {
      message: 'Shipment cancelled successfully',
      data: cancelResponse,
    };
  }

  async findAll(
    page?: number,
    limit?: number,
    filters?: FilterDto,
    type?: string,
    store_id?: number,
    group?: string,
  ) {
    const query = this.invoiceRepository
      .createQueryBuilder('invoice')
      .leftJoinAndSelect('invoice.order', 'order')
      .leftJoinAndSelect('invoice.invoice_items', 'invoice_items')
      .leftJoinAndSelect('invoice_items.order_item', 'order_item')
      .leftJoinAndSelect('order_item.product', 'product')
      .leftJoinAndSelect('order.customer', 'customer')
      .leftJoinAndSelect('invoice.cancel_reason', 'cancel_reason')
      .leftJoinAndSelect('order.store', 'store');

    switch (type) {
      case 'return':
        query.andWhere('invoice.type = :type', { type: 'return' });
        break;
      case 'bill':
        query.andWhere('invoice.type IN (:...types)', {
          types: ['bill', 'cancel'],
        });
        break;
      case 'cancel':
        query.andWhere('invoice.type = :type', { type: 'cancel' });
        break;
    }

    const shouldPaginate = page !== undefined && limit !== undefined && (!group || group !== 'all');

    if (store_id) {
      query.andWhere('store.id = :storeId', { storeId: store_id });
    }

    if (filters?.status?.length) {
      query.andWhere('invoice.status IN (:...status)', {
        status: filters.status,
      });
    }

    if (filters?.from_date && filters?.to_date) {
      query.andWhere('invoice.created_at BETWEEN :from_date AND :to_date', {
        from_date: filters.from_date,
        to_date: filters.to_date,
      });
    }

    if (filters?.search) {
      const search = `%${filters.search.toLowerCase()}%`;
      query.andWhere(
        `(LOWER(CAST("order"."order_code" AS TEXT)) LIKE :search OR
        LOWER(CAST("invoice"."code" AS TEXT)) LIKE :search OR
        LOWER("customer"."name") LIKE :search OR
        LOWER("order"."payment_method") LIKE :search OR
        LOWER("invoice"."status") LIKE :search)`,
        { search },
      );
    }

    if (shouldPaginate && (!group || group !== 'all')) {
      query.skip((page - 1) * limit).take(limit);
    }

    query.orderBy('invoice.id', 'DESC');
    const [invoices, total] = await query.getManyAndCount();

    if (invoices.length === 0) {
      return new ResponseDto(false, 'No invoices found', 404, []);
    }

    const result = await DtoFactory.invoiceListDtoArray(invoices);

    return new ResponseDto(true, 'Orders retrieved successfully', 200, {
      invoice: result,
      total,
      ...(shouldPaginate && {
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      }),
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
        'order.timeline',
        'order.timeline.store',
        'order.timeline.invoice',
        'order.timeline.order',
      ],
    });

    if (!invoice) {
      return new ResponseDto(false, 'Invoice not found', 404);
    }

    const result = await DtoFactory.invoiceDto(invoice);

    return new ResponseDto(true, 'Invoice retrieved successfully', 200, result);
  }

  // Optimized lightweight version for better performance
  async findOneLightweight(id: number): Promise<ResponseDto<any>> {
    try {
      // Get invoice with selective data loading for better performance
      const invoice = await this.invoiceRepository
        .createQueryBuilder('invoice')
        .leftJoinAndSelect('invoice.order', 'order')
        .leftJoinAndSelect('order.customer', 'customer')
        .leftJoinAndSelect('invoice.cancel_reason', 'cancel_reason')
        .leftJoinAndSelect('order.store', 'store')
        .leftJoinAndSelect('invoice.invoice_items', 'invoice_items')
        .leftJoinAndSelect('invoice_items.order_item', 'order_item')
        .leftJoinAndSelect('order_item.product', 'product')
        .leftJoinAndSelect('invoice_items.return_reason', 'return_reason')
        .leftJoinAndSelect('order.timeline', 'timeline')
        .where('invoice.id = :id', { id })
        .getOne();

      if (!invoice) {
        return new ResponseDto(false, 'Invoice not found', 404);
      }

      // Transform using existing factory method
      const result = await DtoFactory.invoiceDto(invoice);

      return new ResponseDto(true, 'Invoice retrieved successfully', 200, result);

    } catch (error) {
      console.error('Error fetching invoice (lightweight):', error);
      return new ResponseDto(false, 'Failed to fetch invoice details', 500);
    }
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
      'out-for-delivery',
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

      // Define allowed transitions for each normal status
      const allowedTransitions = {
        'billed': ['packed'],
        'packed': ['agent-assigned', 'picked', 'out-for-delivery', 'delivered'],
        'agent-assigned': ['picked', 'out-for-delivery', 'delivered'],
        'picked': ['out-for-delivery', 'delivered'],
        'out-for-delivery': ['delivered'],
        'delivered': [], // No transitions allowed from delivered
        'cancelled': [] // No transitions allowed from cancelled
      };

      // Check if the transition is allowed
      const allowedNextStatuses = allowedTransitions[currentStatus] || [];
      if (!allowedNextStatuses.includes(newStatus)) {
        return new ResponseDto(
          false,
          `Cannot transition from '${currentStatus}' to '${newStatus}'. Allowed transitions: ${allowedNextStatuses.join(', ') || 'none'}`,
          400,
        );
      }
    } else if (returnStatusFlow.includes(currentStatus)) {
      if (!returnStatusFlow.includes(newStatus)) {
        return new ResponseDto(
          false,
          'Provided status invalid for return invoice',
          400,
        );
      }

      // Define allowed transitions for each return status
      const allowedTransitions = {
        'created': ['approved', 'liquidated', 'rejected'],
        'approved': ['return-pick-failed', 'return-picked'],
        'return-pick-failed': ['return-picked'],
        'return-picked': ['return-delivered'],
        'return-delivered': [], // No reversal allowed
        'rejected': [], // No reversal allowed
        'liquidated': [] // No reversal allowed
      };

      // Check if the transition is allowed
      const allowedNextStatuses = allowedTransitions[currentStatus] || [];
      if (!allowedNextStatuses.includes(newStatus)) {
        return new ResponseDto(
          false,
          `Cannot transition from '${currentStatus}' to '${newStatus}'. Allowed transitions: ${allowedNextStatuses.join(', ') || 'none'}`,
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

    for (const item of items) {
      const { product, variant, addon } = await this.fetchProduct(
        String(item.product_id),
      );

      if (!product.is_returnable) {
        throw new ResponseDto(
          false,
          `Product ${product.name || item.product_id} is not returnable`,
          400,
        );
      }

      const billedQty = billedQuantities.get(product.id) || 0;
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
      const { product, variant, addon } = await this.fetchProduct(
        String(item.product_id),
      );

      const orderItem = await this.orderItemRepository.findOne({
        where: {
          order: { id: order.id },
          product: { id: product.id },
          ...(addon ? { product_addon: { id: addon.id } } : {}),
          ...(variant ? { product_variant: { id: variant.id } } : {}),
        },
        relations: [
          'order',
          'product',
          ...(addon ? ['product_addon'] : []),
          ...(variant ? ['product_variant'] : []),
        ],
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

  private async fetchProduct(productIdString: string) {
    let product: Product | null = null;
    let variant: ProductVariant | null = null;
    let addon: ProductAddon | null = null;

    if (productIdString.startsWith('v-')) {
      const [, productId, variantId] = productIdString.split('-').map(Number);
      variant = await this.productVariantRepository.findOne({
        where: { id: variantId, product: { id: productId } },
        relations: ['product'],
      });
      if (!variant)
        throw new ResponseDto(
          false,
          `Product variant with id ${productIdString} not found`,
          404,
        );
      product = variant.product;
    } else if (productIdString.startsWith('a-')) {
      const [, productId, addonId] = productIdString.split('-').map(Number);
      addon = await this.productAddonRepository.findOne({
        where: { id: addonId, product: { id: productId } },
        relations: ['product', 'addon'],
      });
      if (!addon)
        throw new ResponseDto(
          false,
          `Product addon with id ${productIdString} not found`,
          404,
        );
      product = addon.product;
    } else {
      product = await this.productRepository.findOneBy({
        fid: productIdString,
      });
      if (!product)
        throw new ResponseDto(
          false,
          `Product with id ${productIdString} not found`,
          404,
        );
    }

    return { product, variant, addon };
  }

  async findByOrderId(orderId: number) {
    const invoice = await this.invoiceRepository
      .createQueryBuilder('invoice')
      .leftJoinAndSelect('invoice.order', 'order')
      .leftJoinAndSelect('invoice.invoice_items', 'invoice_items')
      .leftJoinAndSelect('invoice_items.order_item', 'order_item')
      .leftJoinAndSelect('order_item.product', 'product')
      .leftJoinAndSelect('invoice.cancel_reason', 'cancel_reason')
      .leftJoinAndSelect('invoice_items.return_reason', 'return_reason')
      .leftJoinAndSelect('order.customer', 'customer')
      .leftJoinAndSelect('customer.billing_address', 'billing_address')
      .leftJoinAndSelect('order.shipping_address', 'shipping_address')
      .leftJoinAndSelect('order.timeline', 'timeline')
      .leftJoinAndSelect('timeline.store', 'store')
      .where('order.id = :orderId', { orderId })
      .orderBy('invoice.created_at', 'DESC')
      .getMany();

    if (!invoice) {
      return new ResponseDto(false, 'Invoice not found', 404);
    }

    const result = await DtoFactory.invoiceDtoArray(invoice);

    return new ResponseDto(true, 'Invoice retrieved successfully', 200, result);
  }

  async generateInvoicePdfById(invoiceId: number): Promise<string> {
    const invoice = await this.invoiceRepository
      .createQueryBuilder('invoice')
      .leftJoinAndSelect('invoice.order', 'order')
      .leftJoinAndSelect('invoice.invoice_items', 'invoice_items')
      .leftJoinAndSelect('invoice_items.order_item', 'order_item')
      .leftJoinAndSelect('order_item.product', 'product')
      .leftJoinAndSelect('invoice.cancel_reason', 'cancel_reason')
      .leftJoinAndSelect('invoice_items.return_reason', 'return_reason')
      .leftJoinAndSelect('order.customer', 'customer')
      .where('invoice.id = :invoiceId', { invoiceId })
      .getOne();

    if (!invoice) {
      throw new Error(`Invoice not found for id: ${invoiceId}`);
    }

    const order = invoice.order;
    const isCancelled = !!invoice.cancel_reason;

    const data: InvoiceData = {
      store_logo: (order.store_data as any)?.logo,
      store_name: (order.store_data as any)?.name,
      address: {
        address1: (order.store_data as any)?.address?.address1,
        address2: (order.store_data as any)?.address?.address2,
        address3: (order.store_data as any)?.address?.address3,
        pincode: (order.store_data as any)?.address?.pincode,
      },
      gstin: (order.store_data as any)?.gst_no,
      fssai: (order.store_data as any)?.fssai_no,

      // customer info
      sold_by: order.customer?.name,
      // Use order-time address snapshots for historical accuracy
      bill_to: {
        address1: order.billing_address_snapshot?.address1 || '',
        address2: order.billing_address_snapshot?.address2 || '',
        address3: order.billing_address_snapshot?.address3 || '',
        city: order.billing_address_snapshot?.city || '',
        state: order.billing_address_snapshot?.state || '',
        pincode: order.billing_address_snapshot?.pincode || '',
      },
      customer_contact: order.billing_address_snapshot?.phone || order.customer?.phone,

      ship_to: {
        address1: order.shipping_address_snapshot?.address1 || '',
        address2: order.shipping_address_snapshot?.address2 || '',
        address3: order.shipping_address_snapshot?.address3 || '',
        city: order.shipping_address_snapshot?.city || '',
        state: order.shipping_address_snapshot?.state || '',
        pincode: order.shipping_address_snapshot?.pincode || '',
      },

      // invoice/order meta
      order_code: order.order_code,
      order_date: format(new Date(order.created_at), 'yyyy-MM-dd HH:mm:ss'),
      invoice_code: invoice.code,
      invoice_date: format(new Date(invoice.created_at), 'yyyy-MM-dd HH:mm:ss'),
      canceled: isCancelled,
      cancel_reason: isCancelled ? invoice.cancel_reason.reason : null,
      returned: invoice.invoice_items.some(item => item.return_reason),
      return_reason: invoice.invoice_items.find(item => item.return_reason)?.return_reason?.reason ?? undefined,
      payment_status: order.payment_status,
      // items
      total_items: invoice.invoice_items.length,
      items: invoice.invoice_items.map((invItem, index) => {
        const orderItem = invItem.order_item;
        return {
          sl_no: index + 1,
          product: orderItem.product_name,
          mrp: orderItem.original_price,
          selling_price: orderItem.price,
          quantity: orderItem.quantity,
          total_amount: (orderItem.price * orderItem.quantity).toFixed(2),
        };
      }),

      // totals
      payment_method: order.payment_method,
      sub_total: order.sub_total,
      cgst: order.cgst,
      sgst: order.sgst,
      delivery_charges: order.shipping_charge,
      total: order.total_amount,
      amount_in_words: toWords(order.total_amount) + ' only',
    };

    const pdf = new PdfService();
    const outputPath = path.resolve(process.cwd(), "out", "invoice.pdf");
    await pdf.generatePdfFromTemplate("invoice", data, undefined, outputPath);

    return outputPath;
  }
}

