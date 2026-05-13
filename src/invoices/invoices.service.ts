import { ConfigService } from '@nestjs/config';
import { EnvFileConfigShape, ENV_FILE_NAMESPACE } from 'src/config/env-file.config';
import * as fs from 'fs';
import * as path from 'path';
import { v4 as uuidv4 } from 'uuid';
import { toWords } from 'number-to-words';
import { format } from 'date-fns';
import { toZonedTime } from 'date-fns-tz';

import {
  BadRequestException,
  forwardRef,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Order } from 'src/orders/entities/order.entity';
import { Invoice, PaymentStatus } from './entities/invoice.entity';
import { Repository, DataSource, In, EntityManager } from 'typeorm';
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
import { UpdateInvoicePaymentDto, UpdateInvoiceStatusDto } from './dto/update-invoice-status.dto';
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
import { PdfService, InvoiceData } from 'src/shared/utils/pdf.service';
import { AppLoggerService } from 'src/shared/services/logger.service';
import { AuditLogContext } from 'src/audit-logs/audit-log-context.util';
import { ShiprocketService } from 'src/shiprocket/shiprocket.service';
import { StoreShiprocketPickup } from 'src/stores/entities/store-shiprocket-pickup.entity';
import { ShiprocketAddPickupDto } from 'src/shiprocket/dto/add-pickup.dto';
import { Store } from 'src/stores/entities/store.entity';
import { OutboundSyncQueueService } from 'src/outbound-sync/outbound-sync.queue.service';
import {
  OUTBOUND_BUYER_PATH_SELLER_STATUS,
  OUTBOUND_DELIVERY_PARTNER_PATH_ORDERS,
  OUTBOUND_JOB_TYPE_BUYER_SELLER_STATUS,
  OUTBOUND_JOB_TYPE_DELIVERY_PARTNER_ORDER_CREATE,
  OUTBOUND_JOB_TYPE_DELIVERY_PARTNER_ORDER_STATUS,
  outboundDeliveryPartnerOrderStatusPath,
} from 'src/outbound-sync/outbound-sync.types';
import { OndcService } from 'src/ondc/ondc.service';

const logger = new AppLoggerService();

@Injectable()
export class InvoicesService {
  private readonly logger = new Logger(InvoicesService.name);
  private readonly env: string;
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

    @InjectRepository(StoreShiprocketPickup)
    private readonly storeShiprocketPickupRepository: Repository<StoreShiprocketPickup>,

    @Inject(forwardRef(() => ShiprocketService))
    private readonly shiprocketService: ShiprocketService,

    private readonly configService: ConfigService,

    @InjectRepository(Store)
    private readonly storeRepository: Repository<Store>,

    private readonly outboundSyncQueueService: OutboundSyncQueueService,

    @Inject(forwardRef(() => OndcService))
    private readonly ondcService: OndcService,
  ) {
    const fromFile = this.configService.get<EnvFileConfigShape>(ENV_FILE_NAMESPACE);
    this.env =
      fromFile?.nodeEnv ??
      this.configService.get<string>('NODE_ENV')?.toLowerCase() ??
      'dev';
  }

  async generate(generateInvoiceDto: GenerateInvoiceDto, user?: any) {
    this.logger.log("generateInvoiceDto", JSON.stringify(generateInvoiceDto));
    const { order_id, items, cancel_reason_id, type, preparation_time, cancel_entire_order, is_from_buyer } = generateInvoiceDto;

    // Basic validation outside transaction
    if (!items && !cancel_entire_order) {
      throw new ResponseDto(false, 'Items are required when cancel_entire_order is false', 400, []);
    }

    // Variables to store data needed for external API calls after transaction
    let orderThrough: string | null = null;
    let needsExternalCalls = false;
    let deliveryItems: { name: string, qty: number, price: number }[] = [];
    let savedInvoice: Invoice | null = null;
    let savedInvoiceId: number | null = null;
    let savedInvoiceItems: InvoiceItem[] = [];
    let orderExternalId: string | null = null;
    let orderPreparationTime: string | null = null;

    try {
      await this.dataSource.transaction(async (manager) => {
        const invoiceRepo = manager.getRepository(Invoice);
        const invoiceItemRepo = manager.getRepository(InvoiceItem);
        const orderItemRepo = manager.getRepository(OrderItem);
        const orderRepo = manager.getRepository(Order);

        // Use PostgreSQL advisory lock instead of pessimistic lock
        // Advisory locks are lightweight and don't have LEFT JOIN limitations
        // Using order_id as the lock key (PostgreSQL requires bigint for pg_advisory_xact_lock)
        // pg_advisory_xact_lock waits for the lock (with timeout) instead of failing immediately
        // Set lock timeout to 5 seconds to prevent indefinite waiting
        await manager.query('SET LOCAL lock_timeout = 5000');

        try {
          await manager.query('SELECT pg_advisory_xact_lock($1)', [order_id]);
        } catch (error) {
          // Lock timeout occurred - another transaction is holding the lock
          if (error.code === '57014' || error.message?.includes('timeout')) {
            throw new ResponseDto(
              false,
              'Another invoice generation is in progress for this order. Please try again.',
              409,
              []
            );
          }
          throw error;
        }

        // Load order with relations (no locking needed, advisory lock handles concurrency)
        const order = await orderRepo.findOne({
          where: { id: order_id },
          relations: ['order_items'],
        });

        if (!order) {
          throw new ResponseDto(false, 'Order not found', 404, []);
        }

        // Store order data for external API calls (optimization: avoid re-fetching)
        orderThrough = order.order_through;
        orderExternalId = order.external_order_id;
        orderPreparationTime = order.preparation_time || preparation_time || null;

        // Create Map of order items by ID for O(1) lookup (optimization)
        const orderItemsMap = new Map<number, typeof order.order_items[0]>();
        for (const oi of order.order_items) {
          orderItemsMap.set(oi.id, oi);
        }

        // Re-fetch existing invoices inside transaction after locking
        const existingInvoices = await invoiceRepo.find({
          where: { order: { id: order.id }, type: In(['bill', 'cancel']) },
          relations: ['invoice_items', 'invoice_items.order_item'],
        });

        // Pre-calculate invoiced quantities by order_item_id for O(1) lookup (optimization)
        const invoicedQuantitiesMap = new Map<number, number>();
        for (const invoice of existingInvoices) {
          for (const invoiceItem of invoice.invoice_items) {
            const orderItemId = invoiceItem.order_item.id;
            const currentQty = invoicedQuantitiesMap.get(orderItemId) || 0;
            invoicedQuantitiesMap.set(orderItemId, currentQty + invoiceItem.quantity);
          }
        }

        // Calculate order-level charges (tip_amount and shipping_charge) based on Approach 1
        // This will be stored in the invoice entity for audit trail and performance
        let allocatedShippingCharge = 0;
        let allocatedDeliveryFeeTax = 0;
        let allocatedTipAmount = 0;

        // RETURN invoices: Never include tip/shipping
        if (type !== 'return') {
          // CANCEL invoices: Always include tip/shipping
          if (type === 'cancel') {
            allocatedShippingCharge = Number(order.shipping_charge) || 0;
            allocatedDeliveryFeeTax = Number(order.delivery_fee_tax) || 0;
            allocatedTipAmount = Number(order.tip_amount) || 0;
          } else if (type === 'bill') {
            // BILL invoices: Include tip/shipping only if no other invoices (bill or cancel) exist
            const otherInvoices = existingInvoices.filter(inv =>
              inv.type === 'bill' || inv.type === 'cancel'
            );

            // If no other invoices exist, this is the first invoice - allocate full tip/shipping
            if (otherInvoices.length === 0) {
              allocatedShippingCharge = Number(order.shipping_charge) || 0;
              allocatedDeliveryFeeTax = Number(order.delivery_fee_tax) || 0;
              allocatedTipAmount = Number(order.tip_amount) || 0;
            }
          }
        }

        const shouldPersistPreparationTime =
          !!preparation_time && order.preparation_time !== preparation_time;

        if (preparation_time) {
          order.preparation_time = preparation_time;
        }

        // Validate items inside transaction (after locking)
        if (items && items.length > 0) {
          // Batch fetch all products to reduce database queries while holding lock
          const productIds = items.map(item => String(item.product_id));
          const productMap = await this.batchFetchProducts(productIds, manager);

          for (const item of items) {
            // Use Map lookup instead of Array.find() for O(1) instead of O(n)
            const orderItem = orderItemsMap.get(item.item_id);
            if (!orderItem) {
              throw new ResponseDto(false, `Invalid Item: ${item.item_id}`, 404, []);
            }

            const productData = productMap.get(String(item.product_id));
            if (!productData) {
              throw new ResponseDto(
                false,
                `Product with id ${item.product_id} not found`,
                404,
              );
            }

            if (type === 'cancel') {
              if (!orderItem.is_cancellable) {
                throw new ResponseDto(
                  false,
                  `Product with id ${item.product_id} is not cancellable`,
                  400,
                );
              }
            }

            // Use Map lookup instead of nested loops for O(1) instead of O(n*m)
            const totalInvoicedQuantity = invoicedQuantitiesMap.get(item.item_id) || 0;

            if (item.quantity + totalInvoicedQuantity > orderItem.quantity) {
              throw new ResponseDto(
                false,
                `The order item - "${orderItem.product_name}" already processed all quantities. Could not exceeds available quantity`,
                400,
                [],
              );
            }
          }
        } else if (cancel_entire_order && type === 'cancel') {
          // Handle cancel entire order - validate all items can be cancelled
          for (const orderItem of order.order_items) {
            if (!orderItem.is_cancellable) {
              throw new ResponseDto(
                false,
                `Product with id ${orderItem.product_id || orderItem.id} is not cancellable`,
                400,
              );
            }
          }
        }

        const invoice = invoiceRepo.create();
        invoice.order = order;
        invoice.type = type;
        // Store allocated order-level charges for audit trail and performance
        invoice.shipping_charge = Math.round(allocatedShippingCharge * 100) / 100;
        invoice.delivery_fee_tax = Math.round(allocatedDeliveryFeeTax * 100) / 100;
        invoice.tip_amount = Math.round(allocatedTipAmount * 100) / 100;
        invoice.payment_status = PaymentStatus.PAID;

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
          // Also store the human-readable text for reporting/exports
          invoice.cancel_reason_text = cancelReason.reason ?? null;
          invoice.is_from_buyer = is_from_buyer ?? false;
        } else {
          invoice.status = 'billed';
        }

        if (order.preparation_time) {
          invoice.preparation_time = order.preparation_time;
        }

        // Set user context for audit log (if user is available - manual generation)
        // Auto-invoice will have user as undefined/null, so updated_by will be null
        const userId = user?.id ?? null;
        this.logger.log(`[GENERATE_INVOICE] Invoice for order ${order_id}, User ID: ${userId}`);

        // Store user ID temporarily on the entity itself (non-persisted property)
        // This ensures the subscriber can access it even if entity reference changes
        (invoice as any).__auditUserId = userId;
        this.logger.debug(`[GENERATE_INVOICE] Set __auditUserId property on invoice: ${userId}`);

        // Also set context using the utility (for object reference and ID-based lookup)
        AuditLogContext.setUserId(invoice, userId);
        this.logger.debug(`[GENERATE_INVOICE] Set AuditLogContext for invoice: ${userId}`);

        savedInvoice = await invoiceRepo.save(invoice);
        savedInvoiceId = savedInvoice.id; // Store invoice ID to avoid re-fetching
        this.logger.debug(`[GENERATE_INVOICE] Invoice saved. Entity reference changed: ${savedInvoice !== invoice}`);

        // Also set context on saved invoice in case entity reference changed
        // The ID-based fallback in AuditLogContext will help if reference changed
        AuditLogContext.setUserId(savedInvoice, userId);
        this.logger.debug(`[GENERATE_INVOICE] Set AuditLogContext for savedInvoice: ${userId}`);

        // Copy the temporary property to saved invoice if reference changed
        if (savedInvoice !== invoice && (invoice as any).__auditUserId !== undefined) {
          (savedInvoice as any).__auditUserId = (invoice as any).__auditUserId;
          this.logger.debug(`[GENERATE_INVOICE] Copied __auditUserId to savedInvoice: ${userId}`);
        }

        // Note: Context will be cleared by the subscriber after audit log is created

        // Handle items - either from items array or all order items if cancel_entire_order
        const itemsToProcess = cancel_entire_order && type === 'cancel'
          ? order.order_items.map(oi => ({ item_id: oi.id, product_id: oi.product_id || oi.fid, quantity: oi.quantity }))
          : items || [];

        // Batch create all invoice items (optimization: use already loaded order items, batch save)
        const invoiceItemsToSave: any[] = [];

        for (const item of itemsToProcess) {
          // Use already loaded order item from Map instead of fetching from DB (optimization)
          const orderItem = orderItemsMap.get(item.item_id);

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

          invoiceItemsToSave.push(invoiceItem);

          if (type === 'bill') {
            deliveryItems.push({
              name: orderItem.product_name,
              qty: item.quantity,
              price: Number(orderItem.total_price) || 0,
            });
          }
        }

        // Batch save all invoice items at once instead of individual saves (optimization)
        if (invoiceItemsToSave.length > 0) {
          savedInvoiceItems = await invoiceItemRepo.save(invoiceItemsToSave);
        }

        // Persist order preparation_time when accept flow sends a new value.
        // Keep this write isolated to avoid affecting other invoice generation logic.
        if (shouldPersistPreparationTime) {
          await orderRepo.save(order);
        }

      });

      this.logger.log("invoice generated successfully");

      return new ResponseDto(true, 'Invoice generated successfully', 201, { invoice: savedInvoice, invoice_items: savedInvoiceItems });
    } catch (err) {
      this.logger.error("invoice generation failed", err);

      // If it's a ResponseDto, re-throw it to preserve the original error
      if (err instanceof ResponseDto) {
        throw err;
      }

      return new ResponseDto(
        false,
        err.message || 'Invoice generation failed',
        400,
        [],
      );
    }
  }

  async pushtoDeliveryPartner(order: Order, invoice: Invoice, items: { name: string, qty: number, price: number }[]) {
    try {
      const partnerBase = (
        this.configService.get<string>('TAZTY_DELIVERY_PARTNER_API_BASE_URL') ||
        process.env.TAZTY_DELIVERY_PARTNER_API_BASE_URL ||
        ''
      ).trim();
      const apiKey = (
        this.configService.get<string>('TAZTY_DELIVERY_PARTNER_API_KEY') ||
        process.env.TAZTY_DELIVERY_PARTNER_API_KEY ||
        ''
      ).trim();
      if (!partnerBase || !apiKey) {
        return new ResponseDto(false, 'Delivery partner credentials missing', 500);
      }

      const customerName = order.shipping_address_snapshot?.name || '';
      const customerPhone = order.shipping_address_snapshot?.phone || '';
      const customerEmail = order.shipping_address_snapshot?.email || '';

      const pickupAddressParts = [
        (order.store_data as any)?.name,
        (order.store_data as any)?.address?.address1,
        (order.store_data as any)?.address?.address2,
        (order.store_data as any)?.address?.address3,
        (order.store_data as any)?.address?.city,
        (order.store_data as any)?.address?.state,
        (order.store_data as any)?.address?.pincode,
      ].filter(Boolean);
      const pickup_address = pickupAddressParts.join(', ');

      const deliveryAddressParts = [
        order.shipping_address_snapshot?.address1,
        order.shipping_address_snapshot?.address2,
        order.shipping_address_snapshot?.address3,
        order.shipping_address_snapshot?.city,
        order.shipping_address_snapshot?.state,
        order.shipping_address_snapshot?.pincode,
      ].filter(Boolean);
      const delivery_address = deliveryAddressParts.join(', ');

      const pickup_code = Math.floor(1000 + Math.random() * 9000).toString();
      const delivery_code = Math.floor(1000 + Math.random() * 9000).toString();

      const payload: any = {
        external_ref: order.order_code.toString(),
        restaurant_name: (order.store_data as any)?.name,
        restaurant_phone: (order.store_data as any)?.address?.phone_number,
        customer_name: customerName,
        customer_phone: customerPhone,
        customer_email: customerEmail,
        pickup_address,
        delivery_address,
        priority: 'normal',
        pickup: {
          lat: Number((order.store_data as any)?.address?.latitude || 0) || 0,
          lng: Number((order.store_data as any)?.address?.longitude || 0) || 0,
          pickup_code: pickup_code,
        },
        dropoff: {
          lat: Number(order.shipping_address_snapshot?.gps?.split(',')[0] || 0) || 0,
          lng: Number(order.shipping_address_snapshot?.gps?.split(',')[1] || 0) || 0,
          delivery_code: delivery_code,
        },
        preparation_time: order.preparation_time,
        payment_mode: order.payment_method === 'online' ? 'online' : 'cod',
        payment_collected: order.payment_method === 'online' ? true : false,
        tip_amount: order?.tip_amount || 0,
        delivery_charge: Number(order?.shipping_charge || 0),
        delivery_charge_tax: Number(order?.delivery_fee_tax || 0),
        details: {
          total_amount: order.total_gross_amount || order.total_amount,
          order_notes: order.instructions,
          items,
        },
      };
      logger.log(`Pushing order to delivery partner: ${JSON.stringify(payload)}`);

      if (this.outboundSyncQueueService.isEnabled()) {
        try {
          const referenceId = `dp-order-${order.order_code}-${uuidv4()}`;
          await this.outboundSyncQueueService.enqueueOutboundJob({
            type: OUTBOUND_JOB_TYPE_DELIVERY_PARTNER_ORDER_CREATE,
            referenceId,
            target: 'delivery_partner',
            path: OUTBOUND_DELIVERY_PARTNER_PATH_ORDERS,
            payload: payload as Record<string, unknown>,
            headers: {
              'Content-Type': 'application/json',
              Accept: 'application/json',
            },
            invoiceFollowUp: {
              invoiceId: invoice.id,
              pickupCode: pickup_code,
              deliveryCode: delivery_code,
            },
          });
          return new ResponseDto(
            true,
            'Order queued for delivery partner',
            202,
            { reference_id: referenceId, queued: true },
          );
        } catch (e) {
          const msg = (e as Error)?.message ?? String(e);
          logger.error(
            `Delivery partner order create enqueue failed (no sync fallback): ${msg}`,
          );
          return new ResponseDto(
            false,
            'Failed to queue order for delivery partner',
            503,
            { reason: msg },
          );
        }
      }

      const apiUrl = `${partnerBase.replace(/\/$/, '')}${OUTBOUND_DELIVERY_PARTNER_PATH_ORDERS}`;
      const response = await fetch(apiUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-API-Key': apiKey,
        },
        body: JSON.stringify(payload),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        logger.error(`Delivery partner API failed for order ${order.order_code}: ${response.status} - ${JSON.stringify(data)}`);
        return new ResponseDto(
          false,
          data?.message || `Delivery partner API failed with ${response.status}`,
          response.status,
          { error: data }
        );
      }

      // Store delivery partner response data in invoice
      // Try multiple response structure patterns
      const delivery_order: any = data?.data?.order || data?.order || data?.data;

      if (delivery_order?.id) {
        invoice.delivery_reference_id = delivery_order.id.toString();
        invoice.pickup_code = pickup_code;
        invoice.delivery_code = delivery_code;
        await this.invoiceRepository.save(invoice);
        logger.log(`Successfully saved delivery_reference_id ${invoice.delivery_reference_id} for invoice ${invoice.id}, order ${order.order_code}`);
      } else {
        logger.error(`Delivery partner API response structure unexpected for order ${order.order_code}. Response: ${JSON.stringify(data)}`);
        // Still save invoice but log the issue
        await this.invoiceRepository.save(invoice);
        logger.warn(`Invoice ${invoice.id} saved without delivery_reference_id - webhook lookup may fail`);
      }

      return new ResponseDto(true, 'Order sent to delivery partner', 200, data);
    } catch (error) {
      return new ResponseDto(false, error?.message || 'Delivery partner API error', 500);
    }
  }

  async pushOrderStatusToDeliveryPartner(order_id: string, status: { status: string, preparation_time: string }) {
    try {
      const partnerBase = (
        this.configService.get<string>('TAZTY_DELIVERY_PARTNER_API_BASE_URL') ||
        process.env.TAZTY_DELIVERY_PARTNER_API_BASE_URL ||
        ''
      ).trim();
      const apiKey = (
        this.configService.get<string>('TAZTY_DELIVERY_PARTNER_API_KEY') ||
        process.env.TAZTY_DELIVERY_PARTNER_API_KEY ||
        ''
      ).trim();
      if (!partnerBase || !apiKey) {
        return new ResponseDto(false, 'Delivery partner credentials missing', 500);
      }

      const path = outboundDeliveryPartnerOrderStatusPath(order_id);
      const apiUrl = `${partnerBase.replace(/\/$/, '')}${path}`;

      const payload: any = {
        status: status.status,
        preparation_time: status.preparation_time,
      };
      logger.log(`Delivery partner API payload: ${JSON.stringify(payload)}`);
      logger.log(`Delivery partner API URL: ${apiUrl}`);

      if (this.outboundSyncQueueService.isEnabled()) {
        try {
          const referenceId = uuidv4();
          await this.outboundSyncQueueService.enqueueOutboundJob({
            type: OUTBOUND_JOB_TYPE_DELIVERY_PARTNER_ORDER_STATUS,
            referenceId,
            target: 'delivery_partner',
            path,
            payload: payload as Record<string, unknown>,
            headers: {
              'Content-Type': 'application/json',
              Accept: 'application/json',
            },
          });
          return new ResponseDto(
            true,
            'Order status queued for delivery partner',
            202,
            { reference_id: referenceId, queued: true },
          );
        } catch (e) {
          const msg = (e as Error)?.message ?? String(e);
          logger.error(
            `Delivery partner outbound enqueue failed (no sync fallback): ${msg}`,
          );
          return new ResponseDto(
            false,
            'Failed to queue order status for delivery partner',
            503,
            { reason: msg },
          );
        }
      }

      const response = await fetch(apiUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-API-Key': apiKey,
        },
        body: JSON.stringify(payload),
      });

      const data = await response.json().catch(() => ({}));
      logger.log(`Delivery partner API response: ${JSON.stringify(data)}`);
      if (!response.ok) {
        return new ResponseDto(
          false,
          data?.message || `Delivery partner API failed with ${response.status}`,
          response.status,
          { error: data },
        );
      }

      return new ResponseDto(true, 'Order status pushed to delivery partner', 200, data);
    } catch (error) {
      return new ResponseDto(false, error?.message || 'Delivery partner API error', 500);
    }
  }

  async pushOrderStatusToBuyer(order_id: string, status: {
    status: string,
    preparation_time?: string, estimated_delivery_time?: string, agent_details?:
    {
      name: string, phone?: string, vehicle_number?: string, eta?: string,
      photo?: string
    }, tracking_url?: string, delivery_code?: string,
    cancel_reason?: { code: string, reason: string, cancelled_by?: string }, rider_reassigned?: boolean, payment_status?: string
  }) {
    try {
      const buyer_status = ['billed', 'packed', 'agent-assigned', 'agent-enroute-restaurant',
        'agent-arrived-restaurant', 'restaurant-delay', 'picked', 'out-for-delivery',
        'agent-enroute-to-customer', 'agent-nearby', 'traffic-delay', 'weather-delay',
        'customer-delay', 'operational-delay', 'delivered', 'cancelled'];

      const buyerBase = (
        this.configService.get<string>('TAZTY_BUYER_API_BASE_URL') ||
        process.env.TAZTY_BUYER_API_BASE_URL ||
        ''
      ).trim();
      if (!buyerBase) {
        return new ResponseDto(false, 'Buyer API credentials missing', 500);
      }
      const apiUrl = `${buyerBase}/api${OUTBOUND_BUYER_PATH_SELLER_STATUS}`;
      // Buyer API records rider reassignment during these phases when status is agent-assigned (tracking-only; order row unchanged).
      // Sending the same status again (e.g. picked) is rejected; remap outbound buyer payload only for reassignment.
      const buyerStatusesRemapToAgentAssignedOnReassign = new Set([
        'picked',
        'out-for-delivery',
        'out_for_delivery',
        'agent-arrived-restaurant',
      ]);
      const buyerWebhookStatus =
        status.rider_reassigned &&
        buyerStatusesRemapToAgentAssignedOnReassign.has(status.status)
          ? 'agent-assigned'
          : status.status;

      const payload: any = {
        order_number: order_id,
        status: buyerWebhookStatus,
      };

      if (status?.tracking_url) {
        payload.tracking_url = status?.tracking_url
      }

      if (status?.delivery_code) {
        payload.delivery_code = status?.delivery_code
      }

      if (status?.cancel_reason) {
        payload.cancel_reason = status?.cancel_reason
      }


      let message = '';
      if (buyer_status.includes(buyerWebhookStatus)) {
        switch (buyerWebhookStatus) {
          case 'billed':
            message = `Your order has been confirmed and is getting ready.`;
            if (status.preparation_time) {
              payload.preparation_time = status.preparation_time;
            }
            if (status.estimated_delivery_time) {
              payload.estimated_delivery_time = status.estimated_delivery_time;
            }
            break;
          case 'packed':
            message = `Items are packed and ready for pickup.`;
            break;
          case 'agent-assigned':
            message = `A delivery partner has been assigned. They will pick up your order soon.`;
            if (status.agent_details) {
              payload.agent_details = status.agent_details;
            } else {
              // Default agent details without photo (photo should be a URL if provided)
              payload.agent_details = {
                name: 'Tazty Delivery Partner',
                phone: '9952520699',
                vehicle_number: 'TN-64-TZY-1234',
                estimated_delivery_time: new Date(new Date().getTime() + 1000 * 60 * 10).toISOString(),
              };
            }
            if (status?.rider_reassigned) {
              message = `Your order has been reassigned to a new delivery partner.`;
              payload.rider_reassigned = status.rider_reassigned;
            }
            break;
          case 'agent-enroute-restaurant':
            message = `Delivery partner is on the way to the restaurant.`;
            break;
          case 'agent-arrived-restaurant':
            message = `Delivery partner has arrived at the restaurant.`;
            break;
          case 'restaurant-delay':
            message = `Delivery partner is delayed at the restaurant.`;
            break;
          case 'picked':
            message = `Delivery partner has picked up your order and is on the way.`;
            break;
          case 'out-for-delivery':
            message = `Your order is near your location. Please expect a call from the delivery partner soon.`;
            break;
          case 'agent-enroute-to-customer':
            message = `Delivery partner is on the way to your location.`;
            break;
          case 'agent-nearby':
            message = `Delivery partner is nearby your location.`;
            break;
          case 'traffic-delay':
            message = `Delivery partner is delayed due to traffic.`;
            break;
          case 'weather-delay':
            message = `Delivery partner is delayed due to weather.`;
            break;
          case 'customer-delay':
            message = `Delivery partner is delayed due to customer delay.`;
            break;
          case 'operational-delay':
            message = `Delivery partner is delayed due to operational delay.`;
            break;
          case 'delivered':
            message = `Order delivered. Enjoy your meal.`;
            if (status?.payment_status) {
              payload.payment_status = status.payment_status;
            }
            break;
          case 'cancelled':
            message = status.cancel_reason
              ? `Your order has been cancelled. Reason: ${status.cancel_reason.reason}`
              : `Your order has been cancelled. Refund will be processed as per policy.`;
            payload.cancel_reason = status.cancel_reason;
            break;
          default:
            message = `Order ${buyerWebhookStatus} status not pushed to buyer`;
            break;
        }
        payload.message = message;
      } else {
        message = `Order ${buyerWebhookStatus} status not pushed to buyer`;
      }
      logger.log(`Pushing order status to buyer: ${JSON.stringify(payload)}`);

      if (this.outboundSyncQueueService.isEnabled()) {
        try {
          const referenceId = uuidv4();
          await this.outboundSyncQueueService.enqueueOutboundJob({
            type: OUTBOUND_JOB_TYPE_BUYER_SELLER_STATUS,
            referenceId,
            target: 'buyer',
            path: OUTBOUND_BUYER_PATH_SELLER_STATUS,
            payload: payload as Record<string, unknown>,
            headers: {
              'Content-Type': 'application/json',
              Accept: 'application/json',
            },
          });
          return new ResponseDto(
            true,
            'Order status queued for buyer webhook',
            202,
            { reference_id: referenceId, queued: true },
          );
        } catch (e) {
          const msg = (e as Error)?.message ?? String(e);
          logger.error(
            `Buyer webhook outbound enqueue failed (no sync fallback): ${msg}`,
          );
          return new ResponseDto(
            false,
            'Failed to queue order status for buyer webhook',
            503,
            { reason: msg },
          );
        }
      }

      const response = await fetch(apiUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });
      const data = await response.json().catch(() => ({}));
      logger.log(`Buyer API response: ${JSON.stringify(data)}`);
      if (!response.ok) {
        return new ResponseDto(false, data?.message || `Buyer API failed with ${response.status}`, response.status, { error: data });
      }
      return new ResponseDto(true, 'Order status pushed to buyer', 200, data);
    } catch (error) {
      logger.error(`Error pushing order status to buyer: ${error}`);
      return new ResponseDto(false, error?.message || 'Delivery partner API error', 500);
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

    try {
      const response = await postToLogistics(
        'goswift/shipments/calculate-rate',
        params,
      );

      if (!response || !response.data) {
        // Return 30 as default if response is invalid
        return {
          message: 'Logistic data fetched successfully',
          data: { total: 30 },
        };
      }

      return {
        message: 'Logistic data fetched successfully',
        data: response.data,
      };
    } catch (error) {
      // Log error but return 30 as default instead of throwing
      logger.error('Error fetching delivery charges:', error);
      return {
        message: 'Logistic data fetched successfully',
        data: { total: 30 },
      };
    }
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
      .leftJoinAndSelect('product.category', 'productCategory')
      .leftJoinAndSelect('invoice.order', 'order')
      .leftJoinAndSelect('order.customer', 'customer')
      .leftJoinAndSelect('order.shipping_address', 'shippingAddress')
      .leftJoinAndSelect('order.store', 'store')
      .leftJoinAndSelect('store.config', 'storeConfig')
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

    if (!['prod'].includes(this.env)) {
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
    else {
      const isHyperlocal =
        store.config?.delivery_type !== undefined &&
        ShiprocketService.isHyperlocalDelivery(Number(store.config.delivery_type));
      const isValarOrg = (store.organization_code ?? '').toLowerCase() === 'valar';

      if (isValarOrg) {
        if (this.env == 'prod' && isHyperlocal) {
          const response = await this.createShiprocketHyperlocalShipment(invoice);
          if ((response as any)?.status_code === 1) {
            invoice.status = 'packed';
            invoice.delivery_reference_id = (response as any)?.order_id;
            await this.invoiceRepository.save(invoice);
            return {
              status: true,
              remark: 'Successfully created shipment',
              vendor: 'Shiprocket',
              data: response as any,
            }
          } else {
            return {
              status: false,
              remark: 'Shipment creation failed',
              vendor: 'Shiprocket',
            }
          }
        } else if(this.env == 'prod' && !isHyperlocal) {
          const response = await postToLogistics('goswift/shipments', payload);
          if ((response as any)?.status === true) {
            invoice.tracking_id = response.data.tracking_id;
            invoice.status = 'packed';
            await this.invoiceRepository.save(invoice);
            return response.data;
          } else {
            return {
              status: false,
              remark: 'Shipment creation failed',
              vendor: 'Goswift logistics',
            }
          }
        }else{
          invoice.status = 'packed';
          await this.invoiceRepository.save(invoice);
          return {
            status: true,
            remark: 'Successfully created shipment',
            vendor: 'Valar Delivery'
          }
        }
      }
      else {
        invoice.status = 'packed';
        await this.invoiceRepository.save(invoice);
        return {
          status: true,
          remark: 'Successfully created shipment',
          vendor: 'Tazty Delivery'
        }
      }
    }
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

    let response: Buffer;

    if (!['prod'].includes(this.env)) {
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
      relations: ['order', 'order.store', 'order.store.config'],
    });

    if (!invoice) {
      throw new NotFoundException(`Invoice with ID ${invoiceId} not found`);
    }

    if (!invoice.tracking_id && !invoice.delivery_reference_id) {
      throw new NotFoundException(
        `No tracking ID or delivery reference found for invoice ${invoiceId}`,
      );
    }

    const store = invoice.order?.store;
    const isValarOrg = (store?.organization_code ?? '').toLowerCase() === 'valar';
    const isHyperlocal =
      store?.config?.delivery_type !== undefined &&
      ShiprocketService.isHyperlocalDelivery(Number(store.config.delivery_type));
    const useShiprocket = isValarOrg && isHyperlocal && invoice.delivery_reference_id;

    let cancelResponse: any;

    if (!['prod'].includes(this.env)) {
      cancelResponse = {
        tracking_id: invoice.tracking_id,
        status: 'cancelled',
        cancelled_at: new Date().toISOString(),
        message: 'Shipment cancelled successfully',
      };
    } else if (useShiprocket) {
      try {
        const orderIdNum = Number(invoice.delivery_reference_id);
        if (!Number.isNaN(orderIdNum)) {
          cancelResponse = await this.shiprocketService.cancelOrder({
            ids: [orderIdNum],
            reason: 'Shipment cancelled by seller',
          });
        } else {
          cancelResponse = await this.shiprocketService.cancelOrder({
            awb_codes: invoice.tracking_id ? [invoice.tracking_id] : [],
            reason: 'Shipment cancelled by seller',
          });
        }
      } catch (err: any) {
        this.logger.error(`Shiprocket cancel failed for invoice ${invoiceId}: ${err?.message}`);
        throw new BadRequestException(
          err?.message || 'Failed to cancel shipment with delivery partner.',
        );
      }
    } else {
      if (!invoice.tracking_id) {
        throw new NotFoundException(
          `No tracking ID found for invoice ${invoiceId}. Cannot cancel non-Shiprocket shipment.`,
        );
      }
      cancelResponse = await postToLogistics(
        `goswift/shipments/${invoice.tracking_id}/cancel`,
      );
    }

    return {
      message: 'Shipment cancelled successfully',
      data: cancelResponse,
    };
  }

  private async createShiprocketHyperlocalShipment(invoice: Invoice) {

    const storeId = invoice.order.store.id;
    const store = await this.storeRepository.findOne({ where: { id: storeId }, relations: ['category'] });
    if (!store) {
      throw new Error(`Store not found`);
    }
    const storeName = invoice.order.store_data.name;
    const storeCategoryName = store?.category.name || 'Others';
    const storeAddress = invoice.order.store_data.address;
    const shippingAddress = invoice.order.shipping_address_snapshot;


    let pickup = await this.storeShiprocketPickupRepository.findOne({
      where: { storeId: store.id },
    });

    if (!pickup) {
      const fullAddress = `${storeAddress.address1}, ${storeAddress.address2}, ${storeAddress.address3}`.trim();
      const addPickupDto: ShiprocketAddPickupDto = {
        pickup_location: storeName,
        name: storeName,
        email: storeAddress.email,
        phone: storeAddress.phone_number,
        address: fullAddress,
        city: storeAddress.city,
        state: storeAddress.state,
        country: storeAddress.country,
        pin_code: storeAddress.pincode,
        lat: Number(storeAddress.latitude) || 0,
        long: Number(storeAddress.longitude) || 0,
        is_hyperlocal: 1,
      };
      const addRes = await this.shiprocketService.addPickup(addPickupDto);
      pickup = this.storeShiprocketPickupRepository.create({
        storeId: store.id,
        shiprocketPickupId: addRes.pickup_id,
        shiprocketPickupCode: addRes.address.pickup_code,
        shiprocketCompanyId: addRes.address.company_id,
      });
      await this.storeShiprocketPickupRepository.save(pickup);
    }

    try {
      let customerLat: number | undefined;
      let customerLong: number | undefined;
      if (shippingAddress.gps) {
        const parts = shippingAddress.gps.split(',').map((s) => parseFloat(s.trim()));
        if (parts.length >= 2 && !Number.isNaN(parts[0]) && !Number.isNaN(parts[1])) {
          customerLat = parts[0];
          customerLong = parts[1];
        }
      }
      let orderWeightKg = 0;
      const orderDate = invoice.order.created_at.toISOString();
      //convert to IST - YYYY-MM-DD HH:mm
      const orderDateModified = format(toZonedTime(new Date(orderDate), 'Asia/Kolkata'), 'yyyy-MM-dd HH:mm');
      const mapCategoryForShiprocket = (raw: string | undefined): string => {
        const key = (raw ?? '').trim().toLowerCase();
        if (key === 'f&b') return 'Food';
        if (key === 'electronics') return 'Electronics';
        if (key === 'grocery') return 'Groceries';
        return 'Others';
      };
      const categoryName = mapCategoryForShiprocket(storeCategoryName);
      let subTotal = 0.0;
      const order_items = await Promise.all(
        (invoice.invoice_items ?? []).map(async (invItem) => {
          const oi: OrderItem = invItem.order_item as any;
          const sellingPrice = Number(oi?.price ?? 0);
          subTotal += Number(oi.total_price);
          const product = await this.productRepository.findOne({
            where: { id: oi.product_id },
          });
          const weight = product?.weight ?? 0;
          if (weight > 0) {
            orderWeightKg += weight * oi.quantity;
          }
          return {
            name: oi?.product_name,
            category_name: categoryName,
            sku: oi.product_id.toString(),
            units: oi.quantity,
            selling_price: String(Math.round(sellingPrice * 100) / 100),
          };
        }),
      );
      const createPayload = {
        order_id: invoice.order.order_code,
        order_date: orderDateModified,
        pickup_location: String(pickup.shiprocketPickupCode),
        billing_customer_name: shippingAddress.name,
        billing_last_name: '',
        billing_address: `${shippingAddress.address1}, ${shippingAddress.address2}, ${shippingAddress.address3}`.trim(),
        billing_city: shippingAddress.city,
        billing_pincode: shippingAddress.pincode,
        billing_state: shippingAddress.state,
        billing_country: 'India',
        billing_email: shippingAddress.email ?? undefined,
        billing_phone: String(shippingAddress.phone ?? ''),
        latitude: customerLat,
        longitude: customerLong,
        shipping_is_billing: true,
        order_items: order_items.length ? order_items : undefined,
        payment_method: (invoice.order.payment_method === 'COD' ? 'COD' : 'Prepaid') as 'COD' | 'Prepaid',
        sub_total: subTotal,
        order_weight: orderWeightKg > 0 ? orderWeightKg : 1,
        length: 10,
        breadth: 15,
        height: 20,
        weight: orderWeightKg > 0 ? orderWeightKg : 1,
        shipping_method: 'HL',
      };
      this.logger.log(`Shiprocket create shipment payload: ${JSON.stringify(createPayload)}`);

      const createRes = await this.shiprocketService.createOrder(createPayload);
      this.logger.log(`Shiprocket create shipment response: ${JSON.stringify(createRes)}`);
      if (createRes.status_code === 1) {
        await this.shiprocketService.assignAwb({ shipment_id: String(createRes.shipment_id) });
      }
      return createRes;
    } catch (err: any) {
      this.logger.error(`Shiprocket create shipment failed for invoice ${invoice.id}: ${err?.message}`, err?.stack);
      throw new BadRequestException(
        err?.message?.replace?.(/^Shiprocket: /, '') || 'Shiprocket delivery request failed. Please try again or use standard delivery.',
      );
    }
  }

  async findAll(
    page?: number,
    limit?: number,
    filters?: FilterDto,
    type?: string,
    store_id?: number,
    group?: string,
    isPacked?: boolean,
    organizationCode?: string,
  ) {
    const query = this.invoiceRepository
      .createQueryBuilder('invoice')
      .leftJoinAndSelect('invoice.order', 'order')
      .leftJoinAndSelect('order.invoices', 'order_invoices')
      .leftJoinAndSelect('invoice.invoice_items', 'invoice_items')
      .leftJoinAndSelect('invoice_items.order_item', 'order_item')
      // .leftJoinAndSelect('order_item.product', 'product')
      .leftJoinAndSelect('order.customer', 'customer')
      .leftJoinAndSelect('invoice.cancel_reason', 'cancel_reason')
      .leftJoinAndSelect('invoice_items.return_reason', 'return_reason')
      .leftJoinAndSelect('order.store', 'store')
      .leftJoinAndSelect('store.config', 'store_config')
      .leftJoinAndSelect('store.address', 'store_address')
      .leftJoin(
        (qb) =>
          qb
            .select('audit.order_id', 'order_id')
            .addSelect('audit.invoice_id', 'invoice_id')
            .addSelect(
              `MIN(CASE WHEN audit.status = 'packed' THEN audit.created_at END)`,
              'first_packed_at',
            )
            .addSelect(
              `MIN(CASE WHEN audit.status = 'agent-assigned' THEN audit.created_at END)`,
              'agent_assigned_at',
            )
            .addSelect(
              `MAX(CASE WHEN audit.status = 'delivered' THEN audit.created_at END)`,
              'delivered_at',
            )
            .from('audit_log', 'audit')
            .where(`audit.invoice_id IS NOT NULL`)
            .andWhere(`audit.status IN ('packed','agent-assigned','delivered')`)
            .groupBy('audit.order_id')
            .addGroupBy('audit.invoice_id'),
        'invoice_audit_summary',
        'invoice_audit_summary.order_id = "order".id AND invoice_audit_summary.invoice_id = invoice.id',
      )
      .leftJoin(
        (qb) =>
          qb
            .select('audit.order_id', 'order_id')
            .addSelect(
              `MIN(CASE WHEN audit.status = 'packed' THEN audit.created_at END)`,
              'first_packed_at',
            )
            .addSelect(
              `MIN(CASE WHEN audit.status = 'agent-assigned' THEN audit.created_at END)`,
              'agent_assigned_at',
            )
            .addSelect(
              `MAX(CASE WHEN audit.status = 'delivered' THEN audit.created_at END)`,
              'delivered_at',
            )
            .from('audit_log', 'audit')
            .where(`audit.invoice_id IS NULL`)
            .andWhere(`audit.status IN ('packed','agent-assigned','delivered')`)
            .groupBy('audit.order_id'),
        'order_audit_summary',
        'order_audit_summary.order_id = "order".id',
      )

      .addSelect(
        `CASE
          WHEN COALESCE(invoice_audit_summary.first_packed_at, order_audit_summary.first_packed_at) IS NOT NULL
          THEN TRUE
          ELSE FALSE
        END`,
        'is_packed',
      )
      .addSelect(
        `COALESCE(invoice_audit_summary.first_packed_at, order_audit_summary.first_packed_at)`,
        'first_packed_at',
      )
      .addSelect(
        `COALESCE(invoice_audit_summary.agent_assigned_at, order_audit_summary.agent_assigned_at)`,
        'agent_assigned_at',
      )
      .addSelect(
        `COALESCE(invoice_audit_summary.delivered_at, order_audit_summary.delivered_at)`,
        'delivered_at',
      );

    if (!organizationCode) {
      throw new BadRequestException('Organization code is required');
    }

    query.andWhere('LOWER(store.organization_code) = LOWER(:organizationCode)', {
      organizationCode,
    });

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

    const shouldPaginate =
      page !== undefined && limit !== undefined && (!group || group !== 'all');

    if (store_id) {
      query.andWhere('store.id = :storeId', { storeId: store_id });
    }

    if (filters?.status?.length) {
      const statusArray = Array.isArray(filters.status)
        ? filters.status
        : [filters.status];
      query.andWhere('invoice.status IN (:...status)', {
        status: statusArray,
      });
    }

    if (filters?.from_date && filters?.to_date) {
      query.andWhere('invoice.created_at BETWEEN :from AND :to', {
        from: filters.from_date,
        to: `${filters.to_date} 23:59:59.999`,
      });
    }

    if (filters?.search?.length) {
      const terms = Array.isArray(filters.search)
        ? filters.search
        : [filters.search];

      terms.forEach((term, i) => {
        const search = `%${term.toLowerCase()}%`;
        query.andWhere(
          `(
          LOWER(CAST(order.order_code AS TEXT)) LIKE :s${i}
          OR LOWER(CAST(invoice.code AS TEXT)) LIKE :s${i}
          OR LOWER(customer.name) LIKE :s${i}
          OR LOWER(COALESCE(customer.phone, '')) LIKE :s${i}
          OR LOWER(store.name) LIKE :s${i}
          OR LOWER(order.payment_method) LIKE :s${i}
          OR LOWER(order.external_order_id) LIKE :s${i}
          OR LOWER(invoice.status) LIKE :s${i}
        )`,
          { [`s${i}`]: search },
        );
      });
    }

    if (filters?.date_range) {
      const { start, end } = this.getDateRange(filters.date_range);
      query.andWhere('invoice.created_at BETWEEN :start AND :end', {
        start,
        end,
      });
    }

    if (isPacked === true) {
      query.andWhere(
        `COALESCE(invoice_audit_summary.first_packed_at, order_audit_summary.first_packed_at) IS NOT NULL`,
      );
    }

    if (isPacked === false) {
      query.andWhere(
        `COALESCE(invoice_audit_summary.first_packed_at, order_audit_summary.first_packed_at) IS NULL`,
      );
    }

    query.orderBy('invoice.id', 'DESC');

    const total = await query.clone().getCount();

    // Per-status breakdown when multiple statuses are requested (e.g. in-progress merged view)
    let status_counts: Record<string, number> | undefined;
    const statusArrayForCounts = filters?.status
      ? (Array.isArray(filters.status) ? filters.status : [filters.status])
      : [];
    if (statusArrayForCounts.length > 1) {
      const countsQuery = this.invoiceRepository
        .createQueryBuilder('sc_invoice')
        .leftJoin('sc_invoice.order', 'sc_order')
        .leftJoin('sc_order.customer', 'sc_customer')
        .leftJoin('sc_order.store', 'sc_store')
        .select('sc_invoice.status', 'status')
        .addSelect('COUNT(*)', 'count')
        .where('sc_store.organization_code = :sc_orgCode', { sc_orgCode: organizationCode })
        .andWhere('sc_invoice.type IN (:...sc_types)', { sc_types: ['bill', 'cancel'] })
        .andWhere('sc_invoice.status IN (:...sc_statuses)', { sc_statuses: statusArrayForCounts })
        .groupBy('sc_invoice.status');

      if (filters?.from_date && filters?.to_date) {
        countsQuery.andWhere('sc_invoice.created_at BETWEEN :sc_from AND :sc_to', {
          sc_from: filters.from_date,
          sc_to: `${filters.to_date} 23:59:59.999`,
        });
      } else if (filters?.date_range) {
        const { start: sc_start, end: sc_end } = this.getDateRange(
          filters.date_range as 'today' | 'this_week' | 'this_month',
        );
        countsQuery.andWhere(
          'sc_invoice.created_at BETWEEN :sc_start AND :sc_end',
          { sc_start, sc_end },
        );
      }

      if (filters?.search?.length) {
        const terms = Array.isArray(filters.search)
          ? filters.search
          : [filters.search];
        terms.forEach((term, i) => {
          const scSearch = `%${term.toLowerCase()}%`;
          countsQuery.andWhere(
            `(
              LOWER(CAST(sc_order.order_code AS TEXT)) LIKE :sc_s${i}
              OR LOWER(CAST(sc_invoice.code AS TEXT)) LIKE :sc_s${i}
              OR LOWER(sc_customer.name) LIKE :sc_s${i}
              OR LOWER(COALESCE(sc_customer.phone, '')) LIKE :sc_s${i}
              OR LOWER(sc_store.name) LIKE :sc_s${i}
            )`,
            { [`sc_s${i}`]: scSearch },
          );
        });
      }

      if (store_id) {
        countsQuery.andWhere('sc_store.id = :sc_storeId', { sc_storeId: store_id });
      }

      const countsRaw: { status: string; count: string }[] =
        await countsQuery.getRawMany();
      status_counts = {};
      for (const row of countsRaw) {
        status_counts[row.status] = parseInt(row.count, 10) || 0;
      }
    }

    if (shouldPaginate) {
      query.skip((page - 1) * limit).take(limit);
    }

    const { entities, raw } = await query.getRawAndEntities();

    if (!entities.length) {
      return new ResponseDto(false, 'No invoices found', 404, []);
    }

    const packedMap = new Map<number, boolean>();
    const firstPackedAtMap = new Map<number, Date | null>();

    raw.forEach((r) => {
      const invoiceId = r.invoice_id; // verify exact key from console
      const isPacked =
        r.is_packed === true ||
        r.is_packed === 't' ||
        r.is_packed === 1;

      packedMap.set(invoiceId, isPacked);
      firstPackedAtMap.set(invoiceId, r.first_packed_at ? new Date(r.first_packed_at) : null);
    });

    const agentAssignedAtMap = new Map<number, Date | null>();
    const deliveredAtMap = new Map<number, Date | null>();
    raw.forEach((r) => {
      const invoiceId = r.invoice_id;
      agentAssignedAtMap.set(invoiceId, r.agent_assigned_at ? new Date(r.agent_assigned_at) : null);
      deliveredAtMap.set(invoiceId, r.delivered_at ? new Date(r.delivered_at) : null);
    });

    entities.forEach((invoice) => {
      (invoice as any).isPacked = packedMap.get(invoice.id) ?? false;
      (invoice as any).__firstPackedAt = firstPackedAtMap.get(invoice.id) ?? null;
      (invoice as any).__agentAssignedAt = agentAssignedAtMap.get(invoice.id) ?? null;
      (invoice as any).__deliveredAt = deliveredAtMap.get(invoice.id) ?? null;
    });

    const result = await DtoFactory.invoiceListDtoArray(
      entities,
      packedMap
    );

    return new ResponseDto(true, 'Orders retrieved successfully', 200, {
      invoice: result,
      total,
      ...(status_counts !== undefined && { status_counts }),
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
        'order.invoices',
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
      const { entities: [invoice], raw: [rawRow] } = await this.invoiceRepository
        .createQueryBuilder('invoice')
        .leftJoinAndSelect('invoice.order', 'order')
        .leftJoinAndSelect('order.invoices', 'order_invoices')
        .leftJoinAndSelect('order.customer', 'customer')
        .leftJoinAndSelect('invoice.cancel_reason', 'cancel_reason')
        .leftJoinAndSelect('order.store', 'store')
        .leftJoinAndSelect('invoice.invoice_items', 'invoice_items')
        .leftJoinAndSelect('invoice_items.order_item', 'order_item')
        // .leftJoinAndSelect('order_item.product', 'product')
        .leftJoinAndSelect('invoice_items.return_reason', 'return_reason')
        .leftJoinAndSelect('order.timeline', 'timeline')
        .addSelect(
          `(SELECT MIN(al_aa.created_at) FROM audit_log al_aa WHERE al_aa.invoice_id = invoice.id AND al_aa.status = 'agent-assigned')`,
          'agent_assigned_at',
        )
        .addSelect(
          `(SELECT MAX(al_dv.created_at) FROM audit_log al_dv WHERE al_dv.invoice_id = invoice.id AND al_dv.status = 'delivered')`,
          'delivered_at',
        )
        .where('invoice.id = :id', { id })
        .getRawAndEntities();

      if (!invoice) {
        return new ResponseDto(false, 'Invoice not found', 404);
      }

      (invoice as any).__agentAssignedAt = rawRow?.agent_assigned_at ? new Date(rawRow.agent_assigned_at) : null;
      (invoice as any).__deliveredAt = rawRow?.delivered_at ? new Date(rawRow.delivered_at) : null;

      // Transform using existing factory method
      const result = await DtoFactory.invoiceDto(invoice);

      return new ResponseDto(true, 'Invoice retrieved successfully', 200, result);

    } catch(error) {
      this.logger.error(`Failed to fetch invoice details: ${error}`);
      return new ResponseDto(false, 'Failed to fetch invoice details', 500);
    }
  }

  async updateInvoiceStatus(
    id: number,
    updateInvoiceStatusDto: UpdateInvoiceStatusDto,
    user?: any,
    is_reassignment: boolean = false
  ) {
    const invoice = await this.invoiceRepository.findOne({
      where: { id },
      relations: [
        'order',
        'order.store',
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
      'agent-arrived-restaurant',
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

    const deliveryStatusFlow = [
      'agent-assigned',
      'agent-enroute-restaurant',
      'agent-arrived-restaurant',
      'restaurant-delay',
      'packed',
      'picked',
      'out-for-delivery',
      'agent-enroute-to-customer',
      'agent-nearby',
      'traffic-delay',
      'weather-delay',
      'customer-delay',
      'operational-delay',
      'delivered',
    ];

    const currentStatus = invoice.status;
    const newStatus = updateInvoiceStatusDto.status;

    // 🔐 Allow cancel only for role 1 and 2
    if (newStatus === 'cancelled') {
      const allowedRoles = [1, 2];

      const userRoles = user?.roles || [];

      const isAllowed = userRoles.some(role => allowedRoles.includes(role));

      if (!isAllowed) {
        return new ResponseDto(
          false,
          'You are not authorized to cancel this invoice',
          403,
        );
      }


      if (!updateInvoiceStatusDto.cancel_reason_id) {
        return new ResponseDto(false, 'Cancel reason is required', 400);
      }

      for (const invoiceItem of invoice.invoice_items) {
        const orderItem = invoiceItem.order_item;
        if (!orderItem) continue;

        const cancelQty = invoiceItem.quantity ?? 0;

        orderItem.billed_quantity = Math.max(
          0,
          (orderItem.billed_quantity || 0) - cancelQty
        );

        orderItem.cancelled_quantity =
          (orderItem.cancelled_quantity || 0) + cancelQty;

        const maxAllowed = orderItem.quantity;
        if (orderItem.cancelled_quantity > maxAllowed) {
          orderItem.cancelled_quantity = maxAllowed;
        }

        await this.orderItemRepository.save(orderItem);
      }

      const cancelReason = await this.orderCancelReasonRepository.findOne({
        where: { id: updateInvoiceStatusDto.cancel_reason_id },
      });

      if (!cancelReason) {
        return new ResponseDto(false, 'Invalid cancel reason', 404);
      }

      invoice.status = 'cancelled';
      invoice.type = 'cancel';
      invoice.cancel_reason = cancelReason;
      invoice.cancel_reason_text = updateInvoiceStatusDto.cancel_reason_text || cancelReason.reason;

      // Set user context for audit log
      const userId = user?.id ?? null;
      this.logger.log(`[CANCEL_INVOICE] Invoice ID: ${invoice.id}, Status: ${currentStatus} -> cancelled, User ID: ${userId}`);

      // Store user ID temporarily on the entity itself
      (invoice as any).__auditUserId = userId;
      this.logger.debug(`[CANCEL_INVOICE] Set __auditUserId property on invoice: ${userId}`);

      AuditLogContext.setUserId(invoice, userId);
      this.logger.debug(`[CANCEL_INVOICE] Set AuditLogContext for invoice: ${userId}`);

      const updatedInvoice = await this.invoiceRepository.save(invoice);
      this.logger.debug(`[CANCEL_INVOICE] Invoice saved. Entity reference changed: ${updatedInvoice !== invoice}`);

      // Also set context on saved invoice if reference changed
      if (updatedInvoice !== invoice) {
        (updatedInvoice as any).__auditUserId = userId;
        AuditLogContext.setUserId(updatedInvoice, userId);
        this.logger.debug(`[CANCEL_INVOICE] Copied context to savedInvoice: ${userId}`);
      }

      // Update order status after invoice cancel
      await this.orderService.updateOrderStatus(invoice.order.id, user);

      // Push cancelled status to buyer + delivery partner for Tazty orders only.
      // Keep protection: never push webhooks for non-tazty orders.
      if (invoice.order?.order_through === 'tazty') {
        await this.updateInvoiceStatusToTazty(invoice.order, updatedInvoice, 'cancelled');
      }

      return new ResponseDto(
        true,
        'Invoice cancelled successfully',
        200,
        { updatedInvoice },
      );
    }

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
        'billed': ['packed', 'agent-assigned', 'agent-arrived-restaurant', 'picked', 'out-for-delivery', 'delivered', 'cancelled'],
        'packed': ['agent-assigned', 'agent-arrived-restaurant', 'picked', 'out-for-delivery', 'delivered', 'cancelled'],
        'agent-assigned': ['packed', 'agent-arrived-restaurant', 'picked', 'out-for-delivery', 'delivered', 'cancelled'],
        'agent-arrived-restaurant': ['packed', 'agent-assigned', 'picked', 'out-for-delivery', 'delivered', 'cancelled'],
        'picked': ['out-for-delivery', 'delivered', 'cancelled'],
        'out-for-delivery': ['delivered', 'cancelled'],
        'delivered': [], // No transitions allowed from delivered
        'cancelled': [] // No transitions allowed from cancelled
      };

      // Check if the transition is allowed
      const allowedNextStatuses = allowedTransitions[currentStatus] || [];

      if (is_reassignment && invoice.order.order_through === 'tazty') {
        await this.updateInvoiceStatusToTazty(invoice.order, invoice, currentStatus, true);
      }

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

      // Check if the trans     ition is allowed
      const allowedNextStatuses = allowedTransitions[currentStatus] || [];
      if (!allowedNextStatuses.includes(newStatus)) {
        return new ResponseDto(
          false,
          `Cannot transition from '${currentStatus}' to '${newStatus}'. Allowed transitions: ${allowedNextStatuses.join(', ') || 'none'}`,
          400,
        );
      }
    }
    else if (deliveryStatusFlow.includes(currentStatus)) {
      if (!deliveryStatusFlow.includes(newStatus)) {
        return new ResponseDto(false, 'Provided status invalid for delivery invoice', 400);
      }

      // Define allowed transitions for each delivery status
      const allowedTransitions = {
        'agent-assigned': ['agent-enroute-restaurant', 'agent-arrived-restaurant', 'restaurant-delay', 'packed', 'picked', 'cancelled'],
        'agent-enroute-restaurant': ['agent-arrived-restaurant', 'restaurant-delay', 'packed', 'picked', 'out-for-delivery', 'cancelled'],
        'agent-arrived-restaurant': ['restaurant-delay', 'packed', 'picked', 'out-for-delivery', 'cancelled'],
        'reached-restaurant': ['restaurant-delay', 'packed', 'picked', 'out-for-delivery'],
        'restaurant-delay': ['packed', 'picked', 'out-for-delivery', 'cancelled'],
        'packed': ['agent-arrived-restaurant', 'picked', 'out-for-delivery', 'cancelled'],
        'picked': ['out-for-delivery', 'cancelled'],
        'out-for-delivery': ['delivered', 'cancelled'],
        'agent-enroute-to-customer': ['agent-nearby', 'traffic-delay', 'weather-delay', 'customer-delay', 'operational-delay', 'delivered'],
        'agent-nearby': ['traffic-delay', 'weather-delay', 'customer-delay', 'operational-delay', 'delivered'],
        'traffic-delay': ['weather-delay', 'customer-delay', 'operational-delay', 'delivered'],
        'weather-delay': ['customer-delay', 'operational-delay', 'delivered'],
        'customer-delay': ['operational-delay', 'delivered'],
        'operational-delay': ['delivered'],
        'delivered': [],
        'cancelled': [],
      };

      const allowedNextStatuses = allowedTransitions[currentStatus] || [];

      if (is_reassignment && invoice.order.order_through === 'tazty') {
        await this.updateInvoiceStatusToTazty(invoice.order, invoice, currentStatus, true);
      }

      if (!allowedNextStatuses.includes(newStatus)) {
        return new ResponseDto(false, `Cannot transition from '${currentStatus}' to '${newStatus}'. Allowed transitions:from ${allowedNextStatuses.join(', ') || 'none'}`, 400);
      }
    } else {
      return new ResponseDto(false, 'Current invoice status invalid', 400);
    }

    let storeId = invoice.order.store?.id;
    const store = await this.storeRepository.findOne({
      where: { id: storeId },
      relations: ['config'],
    });

    if (!store) {
      return new ResponseDto(false, 'Store not found', 404);
    }

    if (store?.organization_code.toLowerCase() === 'valar') {
      
      if (this.env == 'prod' && newStatus === 'packed') {
        const response = await this.createShiprocketHyperlocalShipment(invoice);
        logger.log(`Shiprocket shipment created successfully`, JSON.stringify(response));
        const statusCode = (response as any)?.status_code;
        if (statusCode == 1) {
          invoice.delivery_reference_id = (response as any)?.order_id;
          await this.invoiceRepository.save(invoice);
        }
        else {
          return new ResponseDto(false, 'Unable to update status to packed due to Logistics error', 400);
        }
      }
    }

    // Update invoice status and save to trigger audit log subscriber
    invoice.status = newStatus;

    // Set user context for audit log
    const userId = user?.id ?? null;
    this.logger.log(`[UPDATE_INVOICE_STATUS] Invoice ID: ${invoice.id}, Status: ${currentStatus} -> ${newStatus}, User ID: ${userId}`);

    // Store user ID temporarily on the entity itself
    (invoice as any).__auditUserId = userId;
    this.logger.debug(`[UPDATE_INVOICE_STATUS] Set __auditUserId property on invoice: ${userId}`);

    AuditLogContext.setUserId(invoice, userId);
    this.logger.debug(`[UPDATE_INVOICE_STATUS] Set AuditLogContext for invoice: ${userId}`);

    const updatedInvoice = await this.invoiceRepository.save(invoice);
    this.logger.debug(`[UPDATE_INVOICE_STATUS] Invoice saved. Entity reference changed: ${updatedInvoice !== invoice}`);

    // Also set context on saved invoice if reference changed
    if (updatedInvoice !== invoice) {
      (updatedInvoice as any).__auditUserId = userId;
      AuditLogContext.setUserId(updatedInvoice, userId);
      this.logger.debug(`[UPDATE_INVOICE_STATUS] Copied context to savedInvoice: ${userId}`);
    }

    if (!updatedInvoice) {
      throw new Error(`Error updating invoice`);
    }

    const order: Order = await this.orderService.updateOrderStatus(invoice.order.id, user) as any;

    if (!order) {
      throw new Error(`Error updating order status`);
    }

    const orderDetail = await this.orderService.findOneLightweight(invoice.order.id)

    if (orderDetail?.order_through === 'tazty') {
      await this.updateInvoiceStatusToTazty(orderDetail, updatedInvoice, newStatus);
    }else{
      const externalOrderId = orderDetail?.external_order_id||'';
      const payload = await this.ondcService.buildOndcOrderStatusPayload(externalOrderId,false);
      if (payload) {
        try {
          this.logger.log(`[UPDATE_INVOICE_STATUS] ONDC status push payload: ${JSON.stringify(payload)}`);
          const response = await this.ondcService.handleOrderStatusUpdate(payload);
          if (!response.success) {
            this.logger.error(`[UPDATE_INVOICE_STATUS] ONDC status push failed for order ${order.order_code}: ${response.message}`);
          }
          else{
            this.logger.log(`[UPDATE_INVOICE_STATUS] ONDC status push successful for order ${order.order_code}: ${response.message}`);
          }
        } catch (error) {
          this.logger.error(`[UPDATE_INVOICE_STATUS] ONDC status push failed for order ${order.order_code}: ${error?.message ?? error}`);
        }
      }
    }
    return new ResponseDto(true, 'Invoice Status updated successfully', 200, { updatedInvoice });
  }

  async updateInvoiceStatusToTazty(order: Order, invoice: Invoice, status: string, rider_reassigned?: boolean) {
    let param: any = { status };
    switch (status) {
      case 'packed':
        param = { status: 'packed', preparation_time: order?.preparation_time, estimated_delivery_time: new Date(new Date().getTime() + 1000 * 60 * 30).toISOString() };
        await this.pushOrderStatusToDeliveryPartner(order?.order_code.toString(), { status: 'ready', preparation_time: new Date().toISOString() });
        break;
      case 'agent-assigned':
        param = { status: 'agent-assigned', estimated_delivery_time: new Date(new Date().getTime() + 1000 * 60 * 30).toISOString(), agent_details: invoice?.agent_details, tracking_url: invoice?.tracking_id }
        break;
      case 'agent-enroute-restaurant':
      case 'agent-arrived-restaurant':
      case 'restaurant-delay':
        param = { status, agent_details: invoice?.agent_details, tracking_url: invoice?.tracking_id }
        break;
      case 'picked':
      case 'out-for-delivery':
      case 'agent-enroute-to-customer':
      case 'agent-nearby':
      case 'traffic-delay':
      case 'weather-delay':
      case 'customer-delay':
      case 'operational-delay':
        param = { status, agent_details: invoice?.agent_details, tracking_url: invoice?.tracking_id, delivery_code: invoice?.delivery_code }
        break;
      case 'delivered': {
        const isCod = order?.payment_method?.toLowerCase() === 'cod' || order?.payment_method?.toLowerCase() === 'cash';
        param = { status: 'delivered', agent_details: invoice?.agent_details, tracking_url: invoice?.tracking_id, ...(isCod ? { payment_status: 'paid' } : {}) };
        break;
      }
      case 'cancelled':
        // Also notify the delivery-partner (rider app) so rider state/UI updates.
        // NOTE: Rider ingest endpoint matches on `external_ref`, which we set as `order_code`.
        await this.pushOrderStatusToDeliveryPartner(order?.order_code.toString(), {
          status: 'cancelled',
          // delivery-fleet endpoint currently only hard-validates `status`, but our client expects this field.
          preparation_time: new Date().toISOString(),
        });
        param = {
          status: 'cancelled',
          cancel_reason: invoice.cancel_reason ? {
            code: invoice.cancel_reason.code,
            reason: invoice.cancel_reason.reason,
            cancelled_by: invoice.cancel_reason.cancelled_by
          } : null
        };
        break;
    }
    if (rider_reassigned) {
      param.rider_reassigned = true;
    }
    await this.pushOrderStatusToBuyer(order?.external_order_id, param);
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
        const productId = item.order_item.product_id;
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

    // Calculate order-level charges for return invoice (returns never get tip/shipping)
    const allocatedShippingCharge = 0;
    const allocatedDeliveryFeeTax = 0;
    const allocatedTipAmount = 0;

    const invoice = this.invoiceRepository.create({
      order,
      is_from_buyer,
      external_reference_value,
      type: 'return',
      status: 'created',
      // Store allocated order-level charges (return invoices always have 0)
      shipping_charge: allocatedShippingCharge,
      delivery_fee_tax: allocatedDeliveryFeeTax,
      tip_amount: allocatedTipAmount,
    });

    const savedInvoice = await this.invoiceRepository.save(invoice);

    for (const item of items) {
      const { product, variant, addon } = await this.fetchProduct(
        String(item.product_id),
      );

      const orderItem = await this.orderItemRepository.findOne({
        where: {
          order: { id: order.id },
          product_id: product.id,
          // ...(addon ? { product_addon: { id: addon.id } } : {}),
          // ...(variant ? { product_variant: { id: variant.id } } : {}),
        },
        relations: [
          'order',
          // 'product',
          // ...(addon ? ['product_addon'] : []),
          // ...(variant ? ['product_variant'] : []),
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

  /**
   * Batch fetch products to reduce database queries while holding transaction lock
   * Returns a Map of productId -> { product, variant, addon }
   */
  private async batchFetchProducts(
    productIds: string[],
    manager: EntityManager,
  ): Promise<Map<string, { product: Product; variant?: ProductVariant; addon?: ProductAddon }>> {
    const resultMap = new Map();
    const productRepo = manager.getRepository(Product);
    const variantRepo = manager.getRepository(ProductVariant);
    const addonRepo = manager.getRepository(ProductAddon);

    // Separate product IDs by type
    const regularProducts: string[] = [];
    const variantProducts: Array<{ id: string; productId: number; variantId: number }> = [];
    const addonProducts: Array<{ id: string; productId: number; addonId: number }> = [];

    for (const productId of productIds) {
      if (productId.startsWith('v-')) {
        const [, productIdNum, variantId] = productId.split('-').map(Number);
        variantProducts.push({ id: productId, productId: productIdNum, variantId });
      } else if (productId.startsWith('a-')) {
        const [, productIdNum, addonId] = productId.split('-').map(Number);
        addonProducts.push({ id: productId, productId: productIdNum, addonId });
      } else {
        regularProducts.push(productId);
      }
    }

    // Batch fetch regular products using In operator
    if (regularProducts.length > 0) {
      const products = await productRepo.find({
        where: { fid: In(regularProducts) },
      });
      for (const product of products) {
        resultMap.set(product.fid, { product });
      }
    }

    // Batch fetch variants
    if (variantProducts.length > 0) {
      const variantIds = variantProducts.map(v => v.variantId);
      const variants = await variantRepo.find({
        where: { id: In(variantIds) },
        relations: ['product'],
      });
      for (const variant of variants) {
        const variantProduct = variantProducts.find(v => v.variantId === variant.id);
        if (variantProduct) {
          resultMap.set(variantProduct.id, { product: variant.product, variant });
        }
      }
    }

    // Batch fetch addons
    if (addonProducts.length > 0) {
      const addonIds = addonProducts.map(a => a.addonId);
      const addons = await addonRepo.find({
        where: { id: In(addonIds) },
        relations: ['product', 'addon'],
      });
      for (const addon of addons) {
        const addonProduct = addonProducts.find(a => a.addonId === addon.id);
        if (addonProduct) {
          resultMap.set(addonProduct.id, { product: addon.product, addon });
        }
      }
    }

    return resultMap;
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

  async findByOrderId(orderId: number, isOverall?: boolean) {
    const invoice = await this.invoiceRepository
      .createQueryBuilder('invoice')
      .leftJoinAndSelect('invoice.order', 'order')
      .leftJoinAndSelect('order.invoices', 'order_invoices')
      // Load store and its config directly from the order
      .leftJoinAndSelect('order.store', 'store')
      .leftJoinAndSelect('store.config', 'store_config')
      .leftJoinAndSelect('invoice.invoice_items', 'invoice_items')
      .leftJoinAndSelect('invoice_items.order_item', 'order_item')
      // .leftJoinAndSelect('order_item.product', 'product')
      .leftJoinAndSelect('invoice.cancel_reason', 'cancel_reason')
      .leftJoinAndSelect('invoice_items.return_reason', 'return_reason')
      .leftJoinAndSelect('order.customer', 'customer')
      .leftJoinAndSelect('customer.billing_address', 'billing_address')
      .leftJoinAndSelect('order.shipping_address', 'shipping_address')
      .leftJoinAndSelect('order.timeline', 'timeline')
      // Keep timeline's store relation if needed, but with a different alias
      .leftJoinAndSelect('timeline.store', 'timeline_store')
      .leftJoinAndSelect('timeline.updated_by', 'timeline_updated_by')
      .where('order.id = :orderId', { orderId })
      .orderBy('invoice.created_at', 'DESC')
      .getMany();

    if (!invoice) {
      return new ResponseDto(false, 'Invoice not found', 404);
    }

    const result = await DtoFactory.invoiceDtoArray(invoice, isOverall ?? false);

    return new ResponseDto(true, 'Invoice retrieved successfully', 200, result);
  }

  async generateInvoicePdfById(invoiceId: number): Promise<string> {
    const invoice = await this.invoiceRepository
      .createQueryBuilder('invoice')
      .leftJoinAndSelect('invoice.order', 'order')
      .leftJoinAndSelect('order.invoices', 'order_invoices')
      .leftJoinAndSelect('invoice.invoice_items', 'invoice_items')
      .leftJoinAndSelect('invoice_items.order_item', 'order_item')
      // .leftJoinAndSelect('order_item.product', 'product')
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

      // totals - Calculate order-level charges based on Approach 1
      payment_method: order.payment_method,
      sub_total: order.sub_total,
      cgst: order.cgst,
      sgst: order.sgst,
      delivery_charges: 0,
      delivery_fee_tax: 0,
      tip_amount: 0,
      total: 0,
      amount_in_words: '',
    };

    // Use stored tip_amount and shipping_charge if available (preferred for performance)
    // Fallback to calculation for backward compatibility with existing invoices
    let shippingCharge: number;
    let deliveryFeeTax: number;
    let tipAmount: number;

    if (invoice.shipping_charge !== undefined && invoice.tip_amount !== undefined) {
      // Use stored values (new invoices)
      shippingCharge = Number(invoice.shipping_charge) || 0;
      deliveryFeeTax = Number(invoice.delivery_fee_tax) || 0;
      tipAmount = Number(invoice.tip_amount) || 0;
    } else {
      // Calculate dynamically (backward compatibility for old invoices without stored values)
      const orderLevelCharges = await DtoFactory.calculateOrderLevelCharges(invoice);
      shippingCharge = orderLevelCharges.shippingCharge;
      deliveryFeeTax = orderLevelCharges.deliveryFeeTax;
      tipAmount = orderLevelCharges.tipAmount;
    }

    // Calculate total: sub_total + tax + shipping + tip
    const invoiceTotal = Math.round(
      (Number(order.sub_total) + Number(order.cgst) + Number(order.sgst) +
        shippingCharge + deliveryFeeTax + tipAmount) * 100
    ) / 100;

    // Update data object with calculated values
    data.delivery_charges = shippingCharge;
    data.delivery_fee_tax = deliveryFeeTax;
    data.tip_amount = tipAmount;
    data.total = invoiceTotal;
    data.amount_in_words = toWords(invoiceTotal) + ' only';

    const pdf = new PdfService();
    const outputPath = path.resolve(process.cwd(), "out", "invoice.pdf");
    await pdf.generatePdfFromTemplate("invoice", data, undefined, outputPath);

    return outputPath;
  }

  // async cancelInvoiceByOrder(
  //   dto: UpdateInvoiceCancelDto,
  // ) {
  //   const { order_id, status, cancel_code, is_from_buyer } = dto;

  //   const invoice = await this.invoiceRepository.findOne({
  //     where: { order: { id: order_id } },
  //     relations: ['order', 'order.order_items', 'cancel_reason'],
  //     order: { created_at: 'DESC' },
  //   });

  //   if (!invoice) {
  //     return new ResponseDto(false, 'Invoice not found for order', 404);
  //   }

  //   if (invoice.status === 'cancelled') {
  //     return new ResponseDto(
  //       false,
  //       'Invoice already cancelled',
  //       400,
  //     );
  //   }

  //   if (invoice.order.status !== 'billed') {
  //     return new ResponseDto(
  //       false,
  //       `Order cannot be cancelled in ${invoice.order.status} state`,
  //       400,
  //     );
  //   }

  //   if (invoice.status !== 'billed') {
  //     return new ResponseDto(
  //       false,
  //       `Invoice cannot be cancelled in ${invoice.status} state`,
  //       400,
  //     );
  //   }

  //   let cancelReasonId: number | undefined;

  //   if (cancel_code) {
  //     const cancelReason = await this.orderCancelReasonRepository.findOne({
  //       where: { code: cancel_code },
  //     });

  //     if (!cancelReason) {
  //       return new ResponseDto(false, 'Invalid cancel reason', 400);
  //     }

  //     invoice.cancel_reason = cancelReason;
  //     cancelReasonId = cancelReason.id;
  //   }

  //   const invoiceGen = await this.generate({
  //     order_id,
  //     type: 'cancel',
  //     cancel_reason_id: cancelReasonId,
  //     cancel_entire_order: true,
  //     items: [],
  //     preparation_time: invoice.order.preparation_time,
  //   });

  //   invoice.order.status = 'cancelled';

  //   for (const item of invoice.order.order_items) {
  //     item.cancelled_quantity = item.quantity;
  //   }

  //   await this.orderRepository.save(invoice.order);

  //   invoice.status = status;
  //   invoice.type = 'cancel';
  //   invoice.is_from_buyer = is_from_buyer ?? invoice.is_from_buyer;

  //   await this.invoiceRepository.save(invoice);

  //   return new ResponseDto(
  //     true,
  //     'Invoice cancelled successfully',
  //     200,
  //     invoice,
  //   );
  // }

  private getDateRange(range: string) {
    const now = new Date();
    const start = new Date();
    const end = new Date();

    switch (range) {

      case "today":
        start.setHours(0, 0, 0, 0);
        end.setHours(23, 59, 59, 999);
        break;

      case "this_week":
        const day = now.getDay(); // 0 = Sun
        const diff = now.getDate() - day + (day === 0 ? -6 : 1); // Monday start
        start.setDate(diff);
        start.setHours(0, 0, 0, 0);

        end.setDate(diff + 6);
        end.setHours(23, 59, 59, 999);
        break;

      case "this_month":
        start.setDate(1);
        start.setHours(0, 0, 0, 0);

        end.setMonth(end.getMonth() + 1, 0); // last day of month
        end.setHours(23, 59, 59, 999);
        break;
    }

    return { start, end };
  }

  async updateRefundDetails(
    invoiceId: number,
    dto: UpdateInvoicePaymentDto,
    user?: any
  ) {
    const invoice = await this.invoiceRepository.findOne({
      where: { id: invoiceId },
    });

    if (!invoice) {
      throw new NotFoundException('Invoice not found');
    }

    if (
      dto.refund_details &&
      ![PaymentStatus.PAID].includes(
        invoice.payment_status,
      )
    ) {
      throw new BadRequestException(
        'Refund can be processed only for paid invoices',
      );
    }

    if (dto.refund_details) {
      invoice.refund_details = {
        ...dto.refund_details,
        paid_by: user?.id,
        paid_at: new Date(),
      };
    }

    if (invoice.payment_status === PaymentStatus.PAID) {
      invoice.payment_status = PaymentStatus.REFUNDED;
    }

    return this.invoiceRepository.save(invoice);
  }
}
