import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  forwardRef,
} from '@nestjs/common';
import { CreateOrderDto } from './dto/create-order.dto';
import { PreparationTimeDto, UpdateOrderCancelDto, UpdateOrderDto } from './dto/update-order.dto';
import { CartDto } from './dto/cart.dto';
import { InjectRepository } from '@nestjs/typeorm';
import { Product } from 'src/products/entities/product.entity';
import { DataSource, Repository } from 'typeorm';
import { Store } from 'src/stores/entities/store.entity';
import { ResponseDto } from 'src/shared/response.dto';
import { Order } from './entities/order.entity';
import { Customer } from 'src/customers/entities/customer.entity';
import { CustomerBillingAddress } from 'src/customers/entities/customer-billing-address.entity';
import { CustomerShippingAddress } from 'src/customers/entities/customer-shipping-address.entity';
import { OrderItem } from './entities/order-item.entity';
import { OrderCancelReason } from 'src/order-cancel-reasons/entities/order-cancel-reason.entity';
import { Invoice } from 'src/invoices/entities/invoice.entity';
import { InvoiceItem } from 'src/invoices/entities/invoice-item.entity';
import { InvoicesService } from 'src/invoices/invoices.service';
import {
  GenerateInvoiceDto,
  ReturnInvoiceDto,
} from './dto/generate-invoice.dto';
import { DeliveryPartnerStatusDto } from './dto/delivery-partner-status.dto';
import { DtoFactory } from 'src/shared/mappers/factory.util';
import { ProductInventory } from 'src/products/entities/product-inventory.entity';
import { StockService } from 'src/shared/stock.service';
import { ProductVariant } from 'src/products/entities/product-variants.entity';
import { ProductAddon } from 'src/products/entities/product-addon.entity';
import { FilterDto } from 'src/filters/dto/create-filter.dto';
import { MailService } from 'src/shared/mail.service';
import { NotificationsService } from 'src/notifications/notifications.service';
import { NotificationDeliveryQueueService } from 'src/notification-delivery/notification-delivery.queue.service';
import { StoreConfig } from 'src/stores/entities/store-config.entity';
import { OrderSettlement, SettledByType } from 'src/settlements/entities/order-settlement.entity';
import { AuditLogContext } from 'src/audit-logs/audit-log-context.util';
import { OndcService } from 'src/ondc/ondc.service';

@Injectable()
export class OrdersService {
  // Customer matching configuration
  private static readonly CUSTOMER_NAME_SIMILARITY_THRESHOLD = 0.8;
  private readonly logger = new Logger(OrdersService.name);

  /**
   * Normalize buyer_app_settlement_config to ensure string fields are strings
   * This is needed because PostgreSQL JSONB can store numbers, but the seller API expects strings
   */
  private normalizeBuyerAppSettlementConfig(config: any): any {
    if (!config) return config;

    return {
      ...config,
      // Ensure string fields are strings (convert numbers/null to strings for API compatibility)
      withholding_amount: config.withholding_amount !== undefined && config.withholding_amount !== null
        ? String(config.withholding_amount)
        : config.withholding_amount,
      platform_fee: config.platform_fee !== undefined && config.platform_fee !== null
        ? String(config.platform_fee)
        : config.platform_fee,
      platform_fee_tax: config.platform_fee_tax !== undefined && config.platform_fee_tax !== null
        ? String(config.platform_fee_tax)
        : config.platform_fee_tax,
      platform_percent: config.platform_percent !== undefined && config.platform_percent !== null
        ? String(config.platform_percent)
        : config.platform_percent,
      settlement_amount: config.settlement_amount !== undefined && config.settlement_amount !== null
        ? String(config.settlement_amount)
        : config.settlement_amount,
      payment_gateway_charges: config.payment_gateway_charges !== undefined && config.payment_gateway_charges !== null
        ? String(config.payment_gateway_charges)
        : config.payment_gateway_charges,
      payment_gateway_charges_percent: config.payment_gateway_charges_percent !== undefined && config.payment_gateway_charges_percent !== null
        ? String(config.payment_gateway_charges_percent)
        : config.payment_gateway_charges_percent,
    };
  }

  constructor(
    @InjectRepository(Product)
    private readonly productRepository: Repository<Product>,

    @InjectRepository(Store)
    private readonly storeRepository: Repository<Store>,

    @InjectRepository(Order)
    private readonly orderRepository: Repository<Order>,

    @InjectRepository(Customer)
    private readonly customerRepository: Repository<Customer>,

    @InjectRepository(CustomerBillingAddress)
    private readonly customerBillingAddressRepository: Repository<CustomerBillingAddress>,

    @InjectRepository(CustomerShippingAddress)
    private readonly customerShippingAddressRepository: Repository<CustomerShippingAddress>,

    @InjectRepository(OrderItem)
    private readonly orderItemRepository: Repository<OrderItem>,

    @InjectRepository(OrderCancelReason)
    private readonly orderCancelReasonRepository: Repository<OrderCancelReason>,

    @InjectRepository(Invoice)
    private readonly invoiceRepository: Repository<Invoice>,

    @InjectRepository(InvoiceItem)
    private readonly invoiceItemRepository: Repository<InvoiceItem>,

    @Inject(forwardRef(() => InvoicesService))
    private readonly invoiceService: InvoicesService,

    @InjectRepository(ProductInventory)
    private readonly productInventoryRepository: Repository<ProductInventory>,

    @InjectRepository(ProductVariant)
    private readonly productVariantRepository: Repository<ProductVariant>,

    @InjectRepository(ProductAddon)
    private readonly productAddonRepository: Repository<ProductAddon>,

    private readonly stockService: StockService,

    private readonly mailService: MailService,

    @Inject(forwardRef(() => NotificationsService))
    private readonly notificationsService: NotificationsService,

    private readonly notificationDeliveryQueueService: NotificationDeliveryQueueService,

    private readonly dataSource: DataSource,

    @Inject(forwardRef(() => OndcService))
    private readonly ondcService: OndcService,
  ) { }

  async create(createOrderDto: CreateOrderDto) {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      // Validate store exists
      const store = await queryRunner.manager
        .createQueryBuilder(Store, 'store')
        .leftJoinAndSelect('store.config', 'config')
        .leftJoinAndSelect('store.address', 'address')
        .leftJoin('store.category', 'category')
        .addSelect(['category.name'])
        .where('store.id = :id', { id: createOrderDto.store_id })
        .getOne();

      if (!store) {
        throw new ResponseDto(
          false,
          `Store with id ${createOrderDto.store_id} not found`,
          404,
        );
      }

      if (createOrderDto.payment_method === 'online' && createOrderDto.payment_status != 'received') {
        throw new ResponseDto(
          false,
          'For Online Payments, system accepts only paid order status',
          404,
        );
      }

      const isFoodStore = store?.category?.name.toLowerCase().includes('f&b');

      // Handle customer creation/retrieval with multi-app support
      // Look for customer by contact_number + name + email combination for better matching
      const whereCondition: any = {
        phone: createOrderDto.contact_number,
        name: createOrderDto.billing.name,
      };

      if (createOrderDto.billing.email) {
        whereCondition.email = createOrderDto.billing.email;
      } else {
        whereCondition.email = null;
      }

      let customer = await queryRunner.manager.findOne(Customer, {
        where: whereCondition,
      });

      // If no exact match, look for customer with same contact_number and similar details
      if (!customer) {
        const existingCustomers = await queryRunner.manager.find(Customer, {
          where: { phone: createOrderDto.contact_number },
          order: { created_at: 'DESC' },
          take: 5, // Limit to prevent performance issues
        });

        // Try to find a close match based on name similarity
        for (const existingCustomer of existingCustomers) {
          const nameMatch = this.calculateNameSimilarity(
            existingCustomer.name.toLowerCase(),
            createOrderDto.billing.name.toLowerCase()
          );

          // If names are very similar (above threshold), consider it the same customer
          if (nameMatch > OrdersService.CUSTOMER_NAME_SIMILARITY_THRESHOLD) {
            customer = existingCustomer;
            break;
          }
        }
      }

      if (!customer) {
        // Create new customer
        customer = queryRunner.manager.create(Customer, {
          name: createOrderDto.billing.name,
          phone: createOrderDto.contact_number,
          email: createOrderDto.billing.email,
        });
        await queryRunner.manager.save(customer);
      } else {
        // Update existing customer information if it has changed
        let customerUpdated = false;

        // Update display_name to reflect latest name used
        if ((customer.display_name || '') !== createOrderDto.billing.name) {
          customer.display_name = createOrderDto.billing.name;
          customerUpdated = true;
        }

        // Update email if provided and different
        if (createOrderDto.billing.email && customer.email !== createOrderDto.billing.email) {
          customer.email = createOrderDto.billing.email;
          customerUpdated = true;
        }

        if (customerUpdated) {
          await queryRunner.manager.save(customer);
        }
      }

      const preparation_time = isFoodStore ? store.config.order_preparation_time : '';

      // Handle shipping address - reuse existing or create new
      let shippingAddress = await this.findOrCreateShippingAddress(
        queryRunner,
        customer,
        createOrderDto.shipping
      );

      const lastOrder = await queryRunner.manager
        .createQueryBuilder(Order, "o")
        .orderBy("o.id", "DESC")
        .getOne();

      const nextSerial = lastOrder ? lastOrder.id + 1 : 1;
      const order_code = `ORD-${store.id}-${nextSerial}`;

      // Create order
      const order = queryRunner.manager.create(Order, {
        ...createOrderDto,
        order_code,
        store,
        customer,
        shipping_address: shippingAddress,
        store_data: {
          id: store.id,
          name: store.name,
          logo: store.logo,
          gst_no: store.gst_no,
          fssai_no: store.fssai_no,
          address: store.address,
          gst_inclusive: store.config.is_gst_inclusive,
        },
        order_through: createOrderDto.order_through,
        delivery_type: createOrderDto.delivery_type,
        payment_method: createOrderDto.payment_method,
        payment_status: createOrderDto.payment_status,
        status: 'pending',
        preparation_time,
        external_order_id: createOrderDto.external_order_no,
        tax_amount: 0,
        discount_amount: 0,
        sub_total: 0,
        shipping_charge: createOrderDto.delivery_charge || 0,
        platform_fee: createOrderDto.platform_charge || 0,
        delivery_fee_tax: createOrderDto.delivery_fee_tax ?? 0,
        platform_fee_tax: createOrderDto.platform_fee_tax ?? 0,
        tip_amount: createOrderDto.tip_amount || 0,
        cgst: 0,
        sgst: 0,
        igst: 0,
        total_amount: 0,
        // Store address snapshots at order time for historical accuracy
        billing_address_snapshot: {
          name: createOrderDto.billing.name,
          email: createOrderDto.billing.email || '',
          phone: createOrderDto.billing.phone,
          address1: createOrderDto.billing.address.address1,
          address2: createOrderDto.billing.address.address2,
          address3: createOrderDto.billing.address.address3,
          city: createOrderDto.billing.address.city,
          state: createOrderDto.billing.address.state,
          pincode: createOrderDto.billing.address.pincode,
          gps: createOrderDto.billing.address.gps || '',
        },
        shipping_address_snapshot: {
          name: createOrderDto.shipping.name,
          email: createOrderDto.shipping.email || '',
          phone: createOrderDto.shipping.phone,
          address1: createOrderDto.shipping.address.address1,
          address2: createOrderDto.shipping.address.address2,
          address3: createOrderDto.shipping.address.address3,
          city: createOrderDto.shipping.address.city,
          state: createOrderDto.shipping.address.state,
          pincode: createOrderDto.shipping.address.pincode,
          gps: createOrderDto.shipping.address.gps || '',
        },
        // Payment Information
        transaction_id: createOrderDto.transaction_id,
        transaction_amount: createOrderDto.transaction_amount,
        currency: createOrderDto.currency,
        collected_by: createOrderDto.collected_by,
        buyer_app_settlement_config: this.normalizeBuyerAppSettlementConfig(createOrderDto.buyer_app_settlement_config),
        instructions: createOrderDto?.instructions || '',
        total_gross_amount: createOrderDto?.total_amount || 0,
      });

      await queryRunner.manager.save(order);

      // Handle billing address - reuse existing or create new
      let billingAddress = await queryRunner.manager.findOne(CustomerBillingAddress, {
        where: {
          customer: { id: customer.id },
          address1: createOrderDto.billing.address.address1,
          city: createOrderDto.billing.address.city,
          state: createOrderDto.billing.address.state,
          pincode: createOrderDto.billing.address.pincode,
          gps: createOrderDto.billing.address.gps,
        },
      });

      if (!billingAddress) {
        // Mark previous billing addresses as non-primary
        await queryRunner.manager.update(
          CustomerBillingAddress,
          { customer: { id: customer.id }, is_primary: true },
          { is_primary: false }
        );

        billingAddress = queryRunner.manager.create(CustomerBillingAddress, {
          ...createOrderDto.billing.address,
          customer,
          is_primary: true,
        });
        await queryRunner.manager.save(billingAddress);
      } else {
        // If address exists but not primary, make it primary
        if (!billingAddress.is_primary) {
          // Mark previous primary as non-primary
          await queryRunner.manager.update(
            CustomerBillingAddress,
            { customer: { id: customer.id }, is_primary: true },
            { is_primary: false }
          );

          billingAddress.is_primary = true;
          await queryRunner.manager.save(billingAddress);
        }
      }

      // Create order items
      const orderItems = await Promise.all(
        createOrderDto.items.map(async (item) => {
          let product: Product | null = null;
          let variant: ProductVariant | null = null;
          let addon: ProductAddon | null = null;

          if (
            typeof item.product_id === 'string' &&
            item.product_id.startsWith('v-')
          ) {
            const [, productIdString, variantIdString] =
              item.product_id.split('-');
            const productId = Number(productIdString);
            const variantId = Number(variantIdString);

            variant = await queryRunner.manager.findOne(ProductVariant, {
              where: {
                id: variantId,
                product: { id: productId },
              },
              relations: ['product', 'product.additional_information'],
            });

            if (!variant) {
              throw new ResponseDto(
                false,
                `Product variant with id ${item.product_id} not found`,
                404,
              );
            }
            product = variant.product;
          } else if (
            typeof item.product_id === 'string' &&
            item.product_id.startsWith('a-')
          ) {
            const [, productIdString, addonIdString] = item.product_id.split('-');
            const productId = Number(productIdString);
            const addonId = Number(addonIdString);

            addon = await queryRunner.manager.findOne(ProductAddon, {
              where: {
                id: addonId,
                product: { id: productId },
              },
              relations: ['product', 'addon', 'addon.additional_information'],
            });

            if (!addon) {
              throw new ResponseDto(
                false,
                `Product addon with id ${item.product_id} not found`,
                404,
              );
            }

            product = addon.product;
          } else {
            product = await queryRunner.manager.findOne(Product, {
              where: {
                fid: String(item.product_id),
                store: { id: store.id },
              }, relations: ['additional_information']
            });
            if (!product) {
              throw new ResponseDto(
                false,
                `Product with id ${item.product_id} not found`,
                404,
              );
            }
          }

          if (store.config.is_stock_check) {
            let stockQuantity: number;
            if (variant) {
              stockQuantity = variant.stock_quantity;
            } else if (addon) {
              stockQuantity = addon.addon.stock_quantity;
            } else {
              stockQuantity = product.stock_quantity;
            }
            if (stockQuantity < item.quantity) {
              throw new ResponseDto(
                false,
                `Product${variant ? ' variant' : addon ? ' addon' : ''} with id ${item.product_id} has insufficient stock`,
                400,
              );
            }
          }

          let originalPrice: number,
            basePrice: number,
            discountType: string,
            discountValue: number,
            gstPercentage: number;

          if (variant) {
            originalPrice = Number(variant.original_price);
            basePrice = Number(variant.price);
            discountType = variant.discount_type;
            discountValue = Number(variant.discount_value);
            gstPercentage = Number(variant.gst_percentage);
          } else if (addon) {
            originalPrice = Number(addon.addon.price);
            basePrice = Number(addon.addon.price);
            discountType = addon.addon.discount_type;
            discountValue = Number(addon.addon.discount_value);
            gstPercentage = Number(addon.addon.gst_percentage);
          } else {
            originalPrice = Number(product.original_price);
            basePrice = Number(product.price);
            discountType = product.discount_type;
            discountValue = Number(product.discount_value);
            gstPercentage = Number(product.gst_percentage);
          }

          let discountAmountPerUnit = discountValue;
          if (discountType == 'percentage') {
            discountAmountPerUnit = (discountValue / 100) * originalPrice;
          }

          let totalPrice: number;
          let gstPrice = 0;
          let priceExcludingGst = 0;

          if (store.config.is_gst_inclusive) {
            // For GST inclusive: Calculate precise GST amount using proper rounding
            const gstMultiplier = (gstPercentage / 100);
            const divisor = (1 + gstMultiplier);

            // Calculate price excluding GST with precise rounding
            priceExcludingGst = Math.round((basePrice / divisor) * 100) / 100;

            // Calculate GST as the difference, ensuring precise total
            gstPrice = Math.round((basePrice - priceExcludingGst) * 100) / 100;

            // Use the calculated price excluding GST as base price for further calculations
            basePrice = priceExcludingGst;
            totalPrice = Math.round((basePrice * item.quantity) * 100) / 100;
          } else {
            // For GST exclusive: Calculate GST on base price
            gstPrice = Math.round((gstPercentage / 100) * basePrice * 100) / 100;
            totalPrice = Math.round((basePrice * item.quantity) * 100) / 100;
          }

          const additional_information = product?.additional_information as any;
          const product_type = isFoodStore ? additional_information?.food_type || '' : '';


          const orderItem = queryRunner.manager.create(OrderItem, {
            product_id: product.id,
            product_variant: variant ?? undefined,
            product_addon: addon ?? undefined,
            fid: variant ? variant.fid : addon ? addon.fid : product.fid,
            order,
            product_name: variant
              ? variant.name
              : addon
                ? addon.addon.name
                : product.name,
            product_type: product_type,
            quantity: item.quantity,
            original_price: originalPrice,
            price: basePrice,
            discount_type: product.discount_type,
            discount_value: product.discount_value,
            is_gst_inclusive: store.config.is_gst_inclusive,
            gst_price: gstPrice,
            gst_percentage: gstPercentage,
            total_price: totalPrice,
            is_cancellable: product.is_cancellable,
            is_returnable: product.is_returnable,
            return_window: product.return_window,
          });

          return queryRunner.manager.save(orderItem);
        }),
      );

      const shippingCharge = createOrderDto.delivery_charge || 0;
      const shippingChargeTax = createOrderDto.delivery_fee_tax || 0;
      const summary = orderItems.reduce(
        (acc, item) => {
          const {
            quantity,
            original_price,
            price,
            discount_type,
            discount_value,
            gst_percentage,
            gst_price,
          } = item;

          let discountAmount = discount_value;
          if (discount_type == 'percentage') {
            discountAmount = (discount_value / 100) * original_price;
          }

          const gstRate = gst_percentage / 100;
          const cgstRate = gstRate / 2;
          const sgstRate = gstRate / 2;

          // Use precise rounding for all calculations
          const itemSubTotal = Math.round((price * quantity) * 100) / 100;
          const itemDiscountAmount = Math.round((discountAmount * quantity) * 100) / 100;
          const itemTaxAmount = Math.round((gst_price * quantity) * 100) / 100;
          const itemCgst = Math.round((price * cgstRate * quantity) * 100) / 100;
          const itemSgst = Math.round((price * sgstRate * quantity) * 100) / 100;

          acc.sub_total = Math.round((acc.sub_total + itemSubTotal) * 100) / 100;
          acc.discount_amount = Math.round((acc.discount_amount + itemDiscountAmount) * 100) / 100;
          acc.tax_amount = Math.round((acc.tax_amount + itemTaxAmount) * 100) / 100;
          acc.cgst = Math.round((acc.cgst + itemCgst) * 100) / 100;
          acc.sgst = Math.round((acc.sgst + itemSgst) * 100) / 100;
          acc.total_amount = Math.round((acc.total_amount + itemSubTotal + itemTaxAmount) * 100) / 100;

          return acc;
        },
        {
          sub_total: 0,
          discount_amount: 0,
          tax_amount: 0,
          cgst: 0,
          sgst: 0,
          total_amount: 0,
        },
      );
      const tipAmount = createOrderDto.tip_amount || 0;
      summary.total_amount = Math.round((summary.total_amount + shippingCharge + shippingChargeTax + tipAmount) * 100) / 100;

      // Check minimum purchase amount
      const minimumPurchaseAmount = Number(store.config.minimum_purchase_amount || 0);

      // if (summary.total_amount < minimumPurchaseAmount) {
      //   throw new ResponseDto(
      //     false,
      //     `Order total amount must be greater than or equal to minimum purchase amount ₹${minimumPurchaseAmount}`,
      //     400,
      //   );
      // }

      // Update order with calculated totals
      Object.assign(order, {
        sub_total: summary.sub_total,
        discount_amount: summary.discount_amount,
        tax_amount: summary.tax_amount,
        cgst: summary.cgst,
        sgst: summary.sgst,
        total_amount: summary.total_amount,
        shipping_charge: shippingCharge,
        delivery_fee_tax: shippingChargeTax,
        tip_amount: tipAmount,
      });

      const savedOrder = await queryRunner.manager.save(order);

      const isCODPayment = savedOrder.payment_method?.toLowerCase() === 'cash' || savedOrder.payment_method?.toLowerCase() === 'cod' ? true : false;

      const storeConfig = await queryRunner.manager.findOne(StoreConfig, {
        where: { store: { id: store.id } },
      });

      const haveSettlements = true; // Settlement feature enabled
      if (haveSettlements) {

        // Total customer payment (gross amount to be split)
        const totalCustomerPayment = parseFloat(Number(savedOrder.total_amount).toFixed(2));

        // Extract delivery charges from total (GST inclusive)
        const deliveryChargesInclusive = parseFloat(Number(savedOrder.shipping_charge || 0).toFixed(2));

        // Extract platform fee and taxes directly from order table
        const platformFee = parseFloat(Number(savedOrder.platform_fee || 0).toFixed(2));
        const platformFeeTax = parseFloat(Number(savedOrder.platform_fee_tax || 0).toFixed(2));
        const deliveryFeeTax = parseFloat(Number(savedOrder.delivery_fee_tax || 0).toFixed(2));

        // Product subtotal (tax-free product value) - this is the base for commission calculation
        const productSubtotal = parseFloat(Number(savedOrder.sub_total || 0).toFixed(2));
        // Product GST (CGST + SGST) - stored separately
        const productGst = parseFloat(Number(savedOrder.tax_amount || 0).toFixed(2));

        const commissionRate = Number(storeConfig?.order_commission_percentage ?? 0);

        // Calculate platform commission on tax-free product subtotal (8% of subtotal)
        const platformCommission = parseFloat(((productSubtotal * commissionRate) / 100).toFixed(2));

        // Calculate GST on commission (18% tax on commission)
        const commissionGst = parseFloat(((platformCommission * 18) / 100).toFixed(2));

        // Calculate TCS (1% Tax Collected at Source on tax-free product subtotal)
        const tcs = parseFloat(((productSubtotal * 1) / 100).toFixed(2));

        // Calculate ONDC Buyer App Finder Fee (if applicable) - on tax-free subtotal
        let buyerAppFinderFee = 0;
        if (savedOrder.buyer_app_settlement_config && savedOrder.buyer_app_settlement_config.buyer_app_finder_fee_type === 'percent') {
          buyerAppFinderFee = parseFloat(((productSubtotal * parseFloat(savedOrder.buyer_app_settlement_config.buyer_app_finder_fee_amount)) / 100).toFixed(2));
        }

        // Payment gateway charges (1.5% of total customer payment) if payment method is not cash or cod
        const paymentGatewayRate = isCODPayment ? 0 : 1.5;
        const paymentGatewayCharges = parseFloat(((totalCustomerPayment * paymentGatewayRate) / 100).toFixed(2));
        const paymentGatewayGst = parseFloat(((paymentGatewayCharges * 18) / 100).toFixed(2));

        // Store Settlement Calculation
        // commission_amount = platformCommission
        // tax_amount = commissionGst (18% of commission)
        // tcs_amount = tcs (1% of subtotal)
        // net_payout = subtotal - commission_amount - tax_amount - tcs_amount
        const storeNetPayout = parseFloat((productSubtotal - platformCommission - commissionGst - tcs).toFixed(2));

        // Platform Settlement Calculation
        // Platform charges = Payment Gateway Fee + Payment Gateway GST (only)
        const platformCharges = parseFloat((
          paymentGatewayCharges +
          paymentGatewayGst
        ).toFixed(2));

        // Platform earnings base = Platform Commission + Platform Fee
        const platformEarningsBase = parseFloat((platformCommission + platformFee).toFixed(2));
        // Platform net payout = Platform Earnings Base - Payment Gateway Charges
        const platformNetEarnings = parseFloat((platformEarningsBase - platformCharges).toFixed(2));

        // TCS amount (used in settlements)
        const totalTcs = parseFloat(tcs.toFixed(2));

        // Create multiple settlement records - one for each settlement type

        // 1. Buyer App Settlement (if buyer_app_settlement_config exists)
        if (savedOrder.buyer_app_settlement_config &&
          savedOrder.buyer_app_settlement_config.platform_fee &&
          savedOrder.buyer_app_settlement_config.settlement_amount) {
          const buyerCommissionAmount = parseFloat(parseFloat(savedOrder.buyer_app_settlement_config.platform_fee).toFixed(2));
          const buyerTaxAmount = parseFloat((savedOrder.buyer_app_settlement_config.buyer_app_charges_tax || 0).toFixed(2));
          const buyerSettlementAmount = parseFloat(parseFloat(savedOrder.buyer_app_settlement_config.settlement_amount).toFixed(2));

          const buyerAppSettlement = queryRunner.manager.create(OrderSettlement, {
            order: savedOrder,
            payment_type: savedOrder.payment_method,
            settled_by_type: SettledByType.BUYER,
            gross: parseFloat(savedOrder.total_amount?.toString() || totalCustomerPayment.toString()),
            commission_amount: buyerCommissionAmount,
            tax_amount: buyerTaxAmount,
            net_payout: buyerSettlementAmount,
            tcs_amount: 0,
            settled_by: SettledByType.BUYER,
            settled_status: isCODPayment ? 'pending' : 'completed',
          });
          await queryRunner.manager.save(buyerAppSettlement);
        }

        // 2. Store Settlement (Product Owner)
        // commission_amount = platformCommission
        // tax_amount = commissionGst (18% of commission)
        // tcs_amount = tcs (1% of subtotal)
        // net_payout = subtotal - commission_amount - tax_amount - tcs_amount
        // gross = order.total_amount
        const storeSettlement = queryRunner.manager.create(OrderSettlement, {
          order: savedOrder,
          payment_type: savedOrder.payment_method,
          settled_by_type: SettledByType.STORE, // Store who owns the product
          gross: parseFloat(savedOrder.total_amount?.toString() || totalCustomerPayment.toString()),
          commission_amount: platformCommission,
          tax_amount: commissionGst,
          net_payout: storeNetPayout, // Product Subtotal - Platform Commission - Commission GST - TCS
          tcs_amount: totalTcs,
          settled_by: SettledByType.SELLER,
          settled_status: 'pending',
        });
        await queryRunner.manager.save(storeSettlement);

        // 3. Logistics Settlement (Delivery provider)
        // commission_amount = order.shipping_charge
        // tax_amount = order.delivery_fee_tax
        // tcs_amount = 0
        // net_payout = order.shipping_charge (same as commission_amount)
        // gross = order.total_amount
        const logisticsSettlement = queryRunner.manager.create(OrderSettlement, {
          order: savedOrder,
          payment_type: savedOrder.payment_method,
          settled_by_type: SettledByType.LOGISTICS, // Logistics provider
          gross: parseFloat(savedOrder.total_amount?.toString() || totalCustomerPayment.toString()),
          commission_amount: deliveryChargesInclusive,
          tax_amount: parseFloat(deliveryFeeTax.toFixed(2)),
          net_payout: deliveryChargesInclusive, // Logistics receives shipping charge
          tcs_amount: 0, // No TCS on logistics
          settled_by: SettledByType.LOGISTICS,
          settled_status: 'pending',
        });
        await queryRunner.manager.save(logisticsSettlement);

        // 4. SELLER Settlement (Platform/Tazty/Valar earnings)
        // commission_amount = platformCommission
        // tax_amount = commissionGst (18% of commission)
        // tcs_amount = tcs (1% of subtotal)
        // net_payout = commission_amount (only commission, no deductions)
        // gross = order.total_amount
        const sellerNetPayout = parseFloat(platformCommission.toFixed(2));
        const platformSettlement = queryRunner.manager.create(OrderSettlement, {
          order: savedOrder,
          payment_type: savedOrder.payment_method,
          settled_by_type: SettledByType.SELLER, // Tazty/Valar platform
          gross: parseFloat(savedOrder.total_amount?.toString() || totalCustomerPayment.toString()),
          commission_amount: platformCommission,
          tax_amount: commissionGst,
          net_payout: sellerNetPayout, // Platform Commission (only commission, no deductions)
          tcs_amount: totalTcs,
          settled_by: SettledByType.SELLER,
          settled_status: 'pending',
        });
        await queryRunner.manager.save(platformSettlement);

      }

      // Commit the transaction
      await queryRunner.commitTransaction();

      // Auto-generate invoice if enabled
      if (store.config.is_auto_invoice) {
        console.log('store.config.is_auto_invoice: ', store.config.is_auto_invoice);
        const generateInvoiceDto: GenerateInvoiceDto = {
          order_id: savedOrder.id,
          items: orderItems.map((item) => ({
            item_id: item.id,
            product_id: item.product_id,
            quantity: item.quantity,
          })),
          cancel_entire_order: false,
          type: 'bill',
          preparation_time: savedOrder.preparation_time,
        };

        await this.generateInvoice(generateInvoiceDto);
      }


      await this.sendNewOrderPushNotifications(store.id, savedOrder.id);

      // Send notification email (after successful commit)
      const orderData = await this.orderRepository
        .createQueryBuilder('order')
        .leftJoinAndSelect('order.customer', 'customer')
        .leftJoinAndSelect('order.order_items', 'order_items')
        .leftJoin(Product, 'product', 'product.id = order_items.product_id')
        .leftJoinAndSelect('order_items.product_variant', 'product_variant')
        .leftJoinAndSelect('product_variant.product', 'variant_product')
        .leftJoinAndSelect('order_items.product_addon', 'product_addon')
        .leftJoinAndSelect('product_addon.product', 'addon_product')
        .leftJoinAndSelect('product_addon.addon', 'addon')
        .where('order.id = :id', { id: savedOrder.id })
        .orderBy('order.id', 'DESC')
        .getOne();

      if (orderData) {
        const formatOrderData = DtoFactory.orderDto(orderData);
        setImmediate(() => {
          this.mailService
            .orderNotification(store.address.email, formatOrderData)
            .catch((err) => {
              console.error('Error sending order notification email:', err.message);
            });
        });
      }

      const orderDetails = await this.findOne(savedOrder.id);
      return new ResponseDto(
        true,
        `Order created successfully`,
        201,
        orderDetails.data,
      );

    } catch (error) {
      // Rollback transaction on any error
      if (queryRunner.isTransactionActive) {
        await queryRunner.rollbackTransaction();
      }

      console.error('Order creation failed:', error);

      // Handle specific error types
      if (error instanceof ResponseDto) {
        throw error; // Re-throw ResponseDto errors as-is
      }

      throw new BadRequestException(
        new ResponseDto(
          false,
          error.message || 'Order creation failed. Please try again later.',
          400,
        ),
      );
    } finally {
      // Release the query runner
      await queryRunner.release();
    }
  }

  async findAll(
    page: number = 1,
    limit: number = 10,
    filters?: FilterDto,
    storeId?: number,
    organizationCode?: string,
  ) {
    const query = this.orderRepository
      .createQueryBuilder('order')
      .leftJoinAndSelect('order.customer', 'customer')
      .leftJoinAndSelect('customer.billing_address', 'billing_address')
      .leftJoinAndSelect('order.order_items', 'order_items')
      // .leftJoinAndSelect('order_items.product', 'order_product')
      .leftJoinAndSelect('order.store', 'store')
      .leftJoinAndSelect('store.config', 'store_config')
      .leftJoinAndSelect('store.address', 'store_address')
      .leftJoinAndSelect('order.invoices', 'invoice');

    if (storeId) {
      query.andWhere('order.storeId = :storeId', { storeId: storeId });
    }

    if (!organizationCode) {
      throw new BadRequestException('Organization code is required');
    }

    query.andWhere('store.organization_code = :organizationCode', {
      organizationCode,
    });

    if (filters?.status?.length) {
      const statuses = Array.isArray(filters.status)
        ? filters.status
        : [filters.status];
      query.andWhere('order.status IN (:...status)', {
        status: statuses,
      });
    }

    if (filters?.from_date && filters?.to_date) {
      const from = new Date(filters.from_date + 'T00:00:00Z');
      const to = new Date(filters.to_date + 'T23:59:59Z');

      query.andWhere('order.created_at BETWEEN :from AND :to', {
        from,
        to,
      });
    }

    if (filters?.search && filters.search.length) {
      const terms = Array.isArray(filters.search)
        ? filters.search
        : [filters.search];

      terms.forEach((term, index) => {
        const search = `%${term.toLowerCase()}%`;

        query.andWhere(
          `(
        LOWER(CAST(order.order_code AS TEXT)) LIKE :search${index}
        OR LOWER(customer.name) LIKE :search${index}
        OR LOWER(COALESCE(customer.phone, '')) LIKE :search${index}
        OR LOWER(store.name) LIKE :search${index}
        OR LOWER(order.payment_method) LIKE :search${index}
        OR LOWER(order.external_order_id) LIKE :search${index}
        OR LOWER(order.status) LIKE :search${index}
      )`,
          { [`search${index}`]: search },
        );
      });
    }

    if (filters?.date_range) {
      const { start, end } = this.getDateRange(filters.date_range);

      query.andWhere("order.created_at BETWEEN :start AND :end", {
        start,
        end,
      });
    }

    if (filters?.payment_status) {
      query.andWhere(
        'invoice.payment_status = :paymentStatus AND invoice.type = :invoiceType',
        {
          paymentStatus: filters.payment_status,
          invoiceType: 'cancel',
        },
      );
    }

    if (filters?.exclude_payment_status) {
      const excluded = Array.isArray(filters.exclude_payment_status)
        ? filters.exclude_payment_status
        : [filters.exclude_payment_status];
      query.andWhere(
        '(invoice.payment_status NOT IN (:...excludedPaymentStatuses) OR invoice.payment_status IS NULL)',
        { excludedPaymentStatuses: excluded },
      );
    }

    query.skip((page - 1) * limit).take(limit);

    query.orderBy('order.id', 'DESC');

    const [orders, total] = await query.getManyAndCount();

    if (!orders || orders.length === 0) {
      const response: any = {
        orders: [],
        total: 0,
        page,
        limit,
        totalPages: 0,
      };

      // Add cancellation stats if searching for "cancelled"
      if (filters?.search) {
        const searchTerms = Array.isArray(filters.search) ? filters.search : [filters.search];
        if (searchTerms.some(term => term.toLowerCase().includes('cancelled'))) {
          const cancelledCount = await this.getCancelledNonRefundedCount(organizationCode, storeId, filters);
          const refundedCount = await this.getCancelledRefundedCount(organizationCode, storeId, filters);
          response.cancellationStats = {
            cancelledCount,
            refundedCount,
          };
        }
      }

      return new ResponseDto(true, 'No orders found', 200, response);
    }

    const orderList = DtoFactory.orderListDtoArray(orders);

    const response: any = {
      orders: orderList,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };

    // Add cancellation stats if searching for "cancelled"
    if (filters?.search) {
      const searchTerms = Array.isArray(filters.search) ? filters.search : [filters.search];
      if (searchTerms.some(term => term.toLowerCase().includes('cancelled'))) {
        const cancelledCount = await this.getCancelledNonRefundedCount(organizationCode, storeId, filters);
        const refundedCount = await this.getCancelledRefundedCount(organizationCode, storeId, filters);
        response.cancellationStats = {
          cancelledCount,
          refundedCount,
        };
      }
    }

    return new ResponseDto(true, 'Orders retrieved successfully', 200, response);
  }

  async findOne(id: number) {
    const order = await this.orderRepository
      .createQueryBuilder('order')
      .leftJoinAndSelect('order.customer', 'customer')
      .leftJoinAndSelect('customer.billing_address', 'billing_address')
      .leftJoinAndSelect('order.order_items', 'order_items')
      .leftJoin(Product, 'product', 'product.id = order_items.product_id')
      .leftJoinAndSelect('order_items.product_variant', 'product_variant')
      .leftJoinAndSelect('product_variant.product', 'variant_product')
      .leftJoinAndSelect('order_items.product_addon', 'product_addon')
      .leftJoinAndSelect('product_addon.product', 'addon_product')
      .leftJoinAndSelect('product_addon.addon', 'addon')
      .leftJoinAndSelect('order.shipping_address', 'shipping_address')
      .where('order.id = :id', { id })
      .orderBy('order.id', 'DESC')
      .getOne();

    if (!order) {
      throw new ResponseDto(false, `Order with id ${id} not found`, 404);
    }

    const orderData = DtoFactory.orderDto(order);

    return new ResponseDto(
      true,
      `Order retrieved successfully`,
      200,
      orderData,
    );
  }

  async findOneLightweight(id: number) {
    const order = await this.orderRepository
      .createQueryBuilder('order')
      .where('order.id = :id', { id })
      .orderBy('order.id', 'DESC')
      .getOne();
    return order;
  }

  update(id: number, updateOrderDto: UpdateOrderDto) {
    return `This action updates a #${id} order`;
  }

  async preparationTime(preparationTimeDto: PreparationTimeDto) {
    const { order_id, preparation_time } = preparationTimeDto;
    const order = await this.orderRepository.findOne({ where: { id: order_id } });
    if (!order) {
      throw new ResponseDto(false, `Order with id ${order_id} not found`, 404);
    }

    order.preparation_time = preparation_time;
    await this.orderRepository.save(order);

    return new ResponseDto(true, `Preparation time updated successfully`, 200);
  }

  remove(id: number) {
    return `This action removes a #${id} order`;
  }

  async cartSummary(cartDto: CartDto) {
    const { items, store_id, user, apply } = cartDto;

    // const store = await this.storeRepository.findOne({
    //   where: { id: store_id },
    //   relations: ['config', 'address'],
    // });

    // const category = await this.categoryRepository.findOne({
    //   where: { id: store.category.id }
    // });

    const store = await this.storeRepository
      .createQueryBuilder('store')
      .leftJoinAndSelect('store.config', 'config')
      .leftJoinAndSelect('store.address', 'address')
      .leftJoin('store.category', 'category')
      .addSelect([
        'category.id',
        'category.name',
        'category.description',
        'category.icon'
      ])
      .where('store.id = :store_id', { store_id })
      .getOne();

    if (!store) {
      throw new ResponseDto(false, `Store with id ${store_id} not found`, 404);
    }

    let items_unavailable: { product_id: string, name: string }[] = [];
    const cartItems = await Promise.all(
      items.map(async (item) => {
        let product: Product | null = null;
        let variant: ProductVariant | null = null;
        let addon: ProductAddon | null = null;

        if (
          typeof item.product_id === 'string' &&
          item.product_id.startsWith('v-')
        ) {
          const [, productIdString, variantIdString] =
            item.product_id.split('-');
          const productId = Number(productIdString);
          const variantId = Number(variantIdString);

          variant = await this.productVariantRepository.findOne({
            where: {
              id: variantId,
              product: { id: productId },
            },
            relations: ['product'],
          });

          if (!variant) {
            throw new ResponseDto(
              false,
              `Product variant with id ${item.product_id} not found`,
              404,
            );
          }
          product = variant.product;
        } else if (
          typeof item.product_id === 'string' &&
          item.product_id.startsWith('a-')
        ) {
          const [, productIdString, addonIdString] = item.product_id.split('-');
          const productId = Number(productIdString);
          const addonId = Number(addonIdString);

          addon = await this.productAddonRepository.findOne({
            where: {
              id: addonId,
              product: { id: productId },
            },
            relations: ['product', 'addon'],
          });

          if (!addon) {
            throw new ResponseDto(
              false,
              `Product addon with id ${item.product_id} not found`,
              404,
            );
          }

          product = addon.product;
        } else {
          product = await this.productRepository.findOneBy({
            fid: String(item.product_id),
            store: {
              id: store.id,
            },
          });

          if (!product) {
            throw new ResponseDto(
              false,
              `Product with id ${item.product_id} not found`,
              404,
            );
          }
        }

        if (product.status === false) {
          items_unavailable.push({
            product_id: item.product_id.toString(),
            name: product.name,
          });
          return null;
        }

        let maxSaleQty: number;

        if (variant) {
          maxSaleQty = product.max_sale_quantity;
        } else if (addon) {
          maxSaleQty = addon.addon.max_sale_quantity;
        } else {
          maxSaleQty = product.max_sale_quantity;
        }

        if (maxSaleQty > 0 && item.quantity > maxSaleQty) {
          throw new ResponseDto(
            false,
            `You can buy only ${maxSaleQty} units of "${variant ? variant.name : addon ? addon.addon.name : product.name}"`,
            400,
          );
        }

        let stockQuantity: number;
        if (variant) {
          stockQuantity = variant.stock_quantity;
        } else if (addon) {
          stockQuantity = addon.addon.stock_quantity;
        } else {
          stockQuantity = product.stock_quantity;
        }
        if (store.category.name.toLowerCase() != 'f&b' && stockQuantity < item.quantity) {
          throw new ResponseDto(
            false,
            `Product${variant ? ' variant' : addon ? ' addon' : ''} with id ${item.product_id} has insufficient stock`,
            400,
          );
        }

        let originalPrice: number,
          basePrice: number,
          discountType: string,
          discountValue: number,
          gstPercentage: number;

        if (variant) {
          originalPrice = Number(variant.original_price);
          basePrice = Number(variant.price);
          discountType = variant.discount_type;
          discountValue = Number(variant.discount_value);
          gstPercentage = Number(variant.gst_percentage);
        } else if (addon) {
          originalPrice = Number(addon.addon.price);
          basePrice = Number(addon.addon.price);
          discountType = addon.addon.discount_type;
          discountValue = Number(addon.addon.discount_value);
          gstPercentage = Number(addon.addon.gst_percentage);
        } else {
          originalPrice = Number(product.original_price);
          basePrice = Number(product.price);
          discountType = product.discount_type;
          discountValue = Number(product.discount_value);
          gstPercentage = Number(product.gst_percentage);
        }
        const isGstInclusive = store.config.is_gst_inclusive;

        let discountAmountPerUnit = discountValue;
        if (discountType == 'percentage') {
          discountAmountPerUnit = (discountValue / 100) * originalPrice;
        }

        let rateWithGst: number, rateWithoutGst: number, gstAmount: number;

        if (isGstInclusive) {
          // Use the same precise calculation as in order creation
          const gstMultiplier = (gstPercentage / 100);
          const divisor = (1 + gstMultiplier);
          const priceExcludingGst = Math.round((basePrice / divisor) * 100) / 100;
          gstAmount = Math.round((basePrice - priceExcludingGst) * 100) / 100;
          rateWithoutGst = priceExcludingGst;
          rateWithGst = basePrice;
        } else {
          gstAmount = Math.round((gstPercentage / 100) * basePrice * 100) / 100;
          rateWithoutGst = basePrice;
          rateWithGst = Math.round((basePrice + gstAmount) * 100) / 100;
        }

        const totalDiscount = discountAmountPerUnit * item.quantity;

        return {
          product_id: variant ? variant.fid : addon ? addon.fid : product.id,
          name: variant
            ? variant.name
            : addon
              ? addon.addon.name
              : product.name,
          quantity: item.quantity,
          prices: {
            original_price: originalPrice,
            price: basePrice,
            discount: {
              discount_type: discountType,
              discount_value: discountValue,
            },
            gst_percentage: gstPercentage,
            is_gst_inclusive: isGstInclusive,
          },
          rate_with_gst: rateWithGst,
          rate_without_gst: rateWithoutGst,
          gst_amount: gstAmount * item.quantity,
          discount_amount: totalDiscount,
          total_amount: basePrice * item.quantity,
        };
      }),
    );

    const summary = cartItems.reduce(
      (products, item) => {
        if (!item || !item.prices) return products; // Skip null items or items without prices
        // Apply precise rounding for cart summary calculations
        const itemSubTotal = Math.round((item.prices.price * item.quantity) * 100) / 100;
        const itemTax = Math.round(item.gst_amount * 100) / 100;
        const itemDiscount = Math.round(item.discount_amount * 100) / 100;

        products.sub_total = Math.round((products.sub_total + itemSubTotal) * 100) / 100;
        products.total_tax = Math.round((products.total_tax + itemTax) * 100) / 100;
        products.discount_total = Math.round((products.discount_total + itemDiscount) * 100) / 100;
        products.total = Math.round((products.sub_total + products.total_tax) * 100) / 100;
        return products;
      },
      {
        sub_total: 0,
        total_tax: 0,
        discount_total: 0,
        shipping_cost: 0,
        total: 0,
      },
    );

    return new ResponseDto(true, `Cart summary retrieved successfully`, 200, {
      store_id: store.id,
      status: store.status,
      items: cartItems.filter(item => item !== null),
      items_unavailable: items_unavailable || [],
      summary,
    });
  }

  /**
   * Store + eligible-staff FCM for a new order.
   */
  private async sendNewOrderPushNotifications(
    storeId: number,
    orderId: number,
  ): Promise<void> {
    if (this.notificationDeliveryQueueService.isEnabled()) {
      try {
        await this.notificationDeliveryQueueService.enqueueNewOrderPush(
          storeId,
          orderId,
        );
        return;
      } catch (err) {
        this.logger.warn(
          `Notification queue enqueue failed for new order ${orderId}, falling back to sync: ${(err as Error)?.message}`,
        );
      }
    }
    try {
      await this.notificationsService.sendOrderNotificationToStore(
        storeId,
        orderId,
        'pending',
      );
    } catch (error) {
      this.logger.error('Failed to send order notification (sync):', error);
    }
    try {
      await this.notificationsService.sendOrderNotificationToEligibleUsers(
        storeId,
        orderId,
        'pending',
      );
    } catch (error) {
      this.logger.error(
        'Failed to send order notification to eligible users (sync):',
        error,
      );
    }
  }

  /**
   * True when the cancel payload does not cover every order line at full quantity.
   */
  private isPartialOrderCancel(
    orderItems: OrderItem[],
    cancelItems?: { item_id: number; quantity: number }[],
  ): boolean {
    if (!cancelItems?.length) {
      return false;
    }

    const orderItemById = new Map(orderItems.map((oi) => [oi.id, oi]));
    const cancelItemIds = new Set(cancelItems.map((item) => item.item_id));

    if (orderItems.some((oi) => !cancelItemIds.has(oi.id))) {
      return true;
    }

    for (const item of cancelItems) {
      const orderItem = orderItemById.get(item.item_id);
      if (orderItem && item.quantity < orderItem.quantity) {
        return true;
      }
    }

    return false;
  }

  async generateInvoice(generateInvoiceDto: GenerateInvoiceDto, user?: any) {
    this.logger.log("generateInvoiceDto", JSON.stringify(generateInvoiceDto));
    this.logger.log(`[GENERATE_INVOICE] User received: ${user ? `ID=${user.id}, Email=${user.email}` : 'null/undefined'}`);

    const order = await this.orderRepository.findOne({
      where: { id: generateInvoiceDto.order_id },
      relations: ['order_items'],
    });

    if (!order) {
      throw new ResponseDto(
        false,
        `Order with id ${generateInvoiceDto.order_id} not found`,
        404,
      );
    }

    if (generateInvoiceDto.type === 'cancel') {
      if(!generateInvoiceDto.cancel_reason_id) {
        return new ResponseDto(
          false,
          `Cancel reason is required for canceling the order`,
          400,
        );
      }
      if (this.isPartialOrderCancel(order.order_items, generateInvoiceDto.items)) {
        generateInvoiceDto.cancel_entire_order = false;
      }
    }

    this.logger.log("proceeding to generate invoice");

    const invoiceResponse: any = await this.invoiceService.generate(generateInvoiceDto, user);

    if (!invoiceResponse.success) {
      return new ResponseDto(false, invoiceResponse.message, invoiceResponse.statusCode);
    }

    const savedInvoice = invoiceResponse.data?.invoice;
    const savedInvoiceItems = invoiceResponse.data?.invoice_items;
    const canonicalPreparationTime =
      generateInvoiceDto.preparation_time || 'PT10M';

    if (canonicalPreparationTime) {
      // Keep local order instance in sync for downstream webhook payloads
      // triggered in this request lifecycle.
      order.preparation_time = canonicalPreparationTime;
    }

    const updateOrderStatus = await this.updateOrderStatus(order.id, user);

    if (!updateOrderStatus) {
      throw new Error(`Error updating order status`);
    }

    // Handle items update - either from items array or all order items if cancel_entire_order
    const itemsToUpdate = generateInvoiceDto.cancel_entire_order && generateInvoiceDto.type === 'cancel'
      ? order.order_items.map(oi => ({ item_id: oi.id, quantity: oi.quantity }))
      : generateInvoiceDto.items || [];

    await Promise.all(
      itemsToUpdate.map(async (item) => {
        const orderItem = order.order_items.find(
          (detail) => detail.id === item.item_id,
        );

        if (orderItem) {
          if (generateInvoiceDto.type === 'cancel') {
            orderItem.cancelled_quantity += item.quantity;
          } else {
            orderItem.billed_quantity += item.quantity;
          }

          await this.orderItemRepository.save(orderItem);
        }
      }),
    );

    if (order?.store_data?.id && savedInvoice?.id) {
      const invoiceNotifyStatus =
        generateInvoiceDto.type === 'cancel' ? 'cancelled' : 'billed';
      let invoiceNotifyQueued = false;
      if (this.notificationDeliveryQueueService.isEnabled()) {
        try {
          await this.notificationDeliveryQueueService.enqueueInvoiceStorePush(
            order.store_data.id as number,
            order.id as number,
            invoiceNotifyStatus,
            savedInvoice.id,
          );
          invoiceNotifyQueued = true;
        } catch (err) {
          this.logger.warn(
            `Notification queue enqueue failed for invoice ${savedInvoice.id}, falling back to sync: ${(err as Error)?.message}`,
          );
        }
      }
      if (!invoiceNotifyQueued) {
        try {
          await this.notificationsService.sendOrderNotificationToStore(
            order.store_data.id as number,
            order.id as number,
            invoiceNotifyStatus,
          );
        } catch (e) {
          this.logger.error(
            'Failed to send invoice order notification (sync):',
            e,
          );
        }
      }
    }

    if (order.order_through === 'tazty') {
      if (generateInvoiceDto.type === 'bill') {
        await this.invoiceService.pushOrderStatusToBuyer(order.external_order_id, {
          status: 'billed',
          preparation_time: canonicalPreparationTime || undefined,
          estimated_delivery_time: new Date(new Date().getTime() + 1000 * 60 * 30).toISOString()
        });

        const deliveryItems = savedInvoiceItems.map(item => ({
          name: item.order_item.product_name,
          qty: item.quantity,
          price: Number(item?.order_item?.total_price) || 0,
        })) || [];

        this.logger.log(`[GENERATE_INVOICE] Attempting to push order ${order.order_code} to delivery partner`);
        const pushResult = await this.invoiceService.pushtoDeliveryPartner(order, savedInvoice, deliveryItems);
        if (!pushResult.success) {
          this.logger.error(`[GENERATE_INVOICE] Failed to push order ${order.order_code} to delivery partner: ${pushResult.message}. This may cause assignment not to be created.`);
        } else {
          this.logger.log(`[GENERATE_INVOICE] Successfully pushed order ${order.order_code} to delivery partner. Assignment should be created in delivery partner system.`);
        }
      }
      else if (generateInvoiceDto.type === 'cancel') {
        const invoice = invoiceResponse.data.invoice;
        const cancelReason = invoice.cancel_reason;
        await this.invoiceService.pushOrderStatusToBuyer(order.external_order_id, { status: 'cancelled', cancel_reason: cancelReason });
      }
    } else if (
      order.order_through === 'ondc') {
      const payload = await this.ondcService.buildOndcOrderStatusPayload(order.external_order_id,false);
      if (payload) {
        try {
          this.logger.log(`[GENERATE_INVOICE] ONDC status push payload: ${JSON.stringify(payload)}`);
          const response = await this.ondcService.handleOrderStatusUpdate(payload);
          if (!response.success) {
            this.logger.error(
              `[GENERATE_INVOICE] ONDC status push failed for order ${order.order_code}: ${response.message}`,
            );
          } else {
            this.logger.log(
              `[GENERATE_INVOICE] ONDC status push successful for order ${order.order_code}: ${response.message}`,
            );
          }
        } catch (error) {
          this.logger.error(
            `[GENERATE_INVOICE] ONDC status push failed for order ${order.order_code}: ${error?.message ?? error}`,
          );
        }
      }
    }

    return new ResponseDto(true, 'Invoice Created Successfully', 200, { invoice: savedInvoice, invoice_items: savedInvoiceItems });
  }

  async updateOrderStatus(order_id: number, user?: any) {
    const statusFlow = [
      'billed',
      'agent-assigned',
      'packed',
      'agent-assigned',
      'picked',
      'out-for-delivery',
      'delivered',
      'cancelled',
    ];
    const shippingStatuses = [
      'packed',
      'agent-assigned',
      'picked',
      'out-for-delivery',
    ];

    const order = await this.orderRepository.findOneOrFail({
      where: { id: order_id },
      relations: [
        'order_items',
        'invoices',
        'invoices.invoice_items',
        'invoices.invoice_items.order_item',
        'store', // Include store to avoid reload in subscriber
      ],
    });

    const itemStatusMap = new Map<number, string>();

    for (const item of order.order_items) {
      let highestStatus: string | null = null;

      for (const inv of order.invoices) {
        if (inv.type === 'return') continue;
        for (const invItem of inv.invoice_items) {
          if (invItem.order_item.id === item.id) {
            if (
              highestStatus === null ||
              statusFlow.indexOf(inv.status) > statusFlow.indexOf(highestStatus)
            ) {
              highestStatus = inv.status;
            }
          }
        }
      }

      itemStatusMap.set(item.id, highestStatus ?? '');
    }

    const statuses = Array.from(itemStatusMap.values());

    const all = (arr: string[], values: string[]) =>
      arr.every((s) => values.includes(s));
    const some = (arr: string[], values: string[]) =>
      arr.some((s) => values.includes(s));
    const only = (arr: string[], value: string) =>
      arr.every((s) => s === value);

    function getTotalQtyByType(itemId: number, type: string): number {
      return order.invoices.reduce((sum, inv) => {
        if (inv.type === type && inv.type !== 'return') {
          for (const invItem of inv.invoice_items) {
            if (invItem.order_item.id === itemId) {
              sum += invItem.quantity ?? 0;
            }
          }
        }
        return sum;
      }, 0);
    }

    function getTotalQtyByTypeAndStatus(
      type: string,
      statusList: string[],
    ): number {
      return order.invoices.reduce((sum, inv) => {
        if (inv.type === type && statusList.includes(inv.status)) {
          for (const invItem of inv.invoice_items) {
            sum += invItem.quantity ?? 0;
          }
        }
        return sum;
      }, 0);
    }

    const totalOrderedQty = order.order_items.reduce(
      (sum, item) => sum + item.quantity,
      0,
    );

    const allItemsFullyProcessed = order.order_items.every((item) => {
      const billedQty = getTotalQtyByType(item.id, 'bill');
      const cancelledQty = getTotalQtyByType(item.id, 'cancel');
      return billedQty + cancelledQty >= item.quantity;
    });

    const relevantInvoices = order.invoices.filter(
      (inv) => inv.type !== 'cancel' && inv.type !== 'return',
    );

    const invoiceStatusesFiltered = relevantInvoices.map((inv) => inv.status);

    const totalCancelledQty = getTotalQtyByTypeAndStatus('cancel', [
      'cancelled',
    ]);
    const totalDeliveredQty = getTotalQtyByTypeAndStatus('bill', ['delivered']);
    const totalBilledQty = getTotalQtyByTypeAndStatus('bill', ['billed']);
    const totalShippedQty = getTotalQtyByTypeAndStatus(
      'bill',
      shippingStatuses,
    );

    let newOrderStatus = order.status;

    const allQuantitiesCompleted =
      totalCancelledQty + totalDeliveredQty === totalOrderedQty;
    const hasDeliveredItems = totalDeliveredQty > 0;
    const hasCancelledItems = totalCancelledQty > 0;

    if (allQuantitiesCompleted) {
      if (totalCancelledQty === totalOrderedQty) {
        newOrderStatus = 'cancelled';
      } else if (hasDeliveredItems) {
        newOrderStatus = 'completed';
      }
    } else if (hasDeliveredItems) {
      newOrderStatus = 'part-completed';
    } else if (
      totalShippedQty === totalOrderedQty - totalCancelledQty &&
      invoiceStatusesFiltered.every((s) => shippingStatuses.includes(s))
    ) {
      newOrderStatus = 'shipped';
    } else if (totalShippedQty > 0) {
      newOrderStatus = 'part-shipped';
    } else if (allItemsFullyProcessed) {
      const nonCancelledStatuses = statuses.filter((s) => s !== 'cancelled');

      if (nonCancelledStatuses.every((s) => s === 'billed')) {
        newOrderStatus = 'billed';
      } else if (some(nonCancelledStatuses, shippingStatuses)) {
        if (nonCancelledStatuses.every((s) => shippingStatuses.includes(s))) {
          newOrderStatus = 'shipped';
        } else {
          newOrderStatus = 'part-shipped';
        }
      }
    } else {
      const anyItemPartiallyOrFullyBilled = order.order_items.some((item) => {
        const billedQty = getTotalQtyByType(item.id, 'bill');
        const cancelledQty = getTotalQtyByType(item.id, 'cancel');
        return billedQty > 0 && billedQty + cancelledQty <= item.quantity;
      });

      const notAllItemsFullyProcessed = !order.order_items.every((item) => {
        const billedQty = getTotalQtyByType(item.id, 'bill');
        const cancelledQty = getTotalQtyByType(item.id, 'cancel');
        return billedQty + cancelledQty >= item.quantity;
      });

      if (anyItemPartiallyOrFullyBilled && notAllItemsFullyProcessed) {
        newOrderStatus = 'part-billed';
      } else if (some(statuses, shippingStatuses)) {
        newOrderStatus = 'part-shipped';
      }
    }

    const returnStatuses = ['return-delivered', 'liquidated', 'rejected'];

    const regularInvoices = order.invoices.filter(
      (inv) => inv.type !== 'cancel' && inv.type !== 'return',
    );
    const returnInvoices = order.invoices.filter(
      (inv) => inv.type === 'return',
    );
    const cancelInvoices = order.invoices.filter(
      (inv) => inv.type === 'cancel',
    );

    const allRegularDelivered =
      regularInvoices.length > 0 &&
      regularInvoices.every((inv) => inv.status === 'delivered');

    const allReturnsSettled =
      returnInvoices.length === 0 ||
      returnInvoices.every((inv) => returnStatuses.includes(inv.status));

    const allCancelledSettled =
      cancelInvoices.length === 0 ||
      cancelInvoices.every((inv) => inv.status === 'cancelled');

    if (order.status === 'part-completed' || newOrderStatus === 'completed') {
      // if (!(allRegularDelivered && allReturnsSettled && allCancelledSettled)) {
      // INF-250: Remove allReturnsSettled - In Return State not settled, the order state will not to be updated.
      if (!(allRegularDelivered && allCancelledSettled)) { 
        newOrderStatus = 'part-completed';
      }
    }

    order.status = newOrderStatus;

    // Set user context for audit log
    const userId = user?.id ?? null;
    this.logger.log(`[UPDATE_ORDER_STATUS] Order ID: ${order.id}, Status: ${order.status} -> ${newOrderStatus}, User ID: ${userId}`);

    // Store user ID temporarily on the entity itself (non-persisted property)
    // This ensures the subscriber can access it even if entity reference changes
    (order as any).__auditUserId = userId;
    this.logger.debug(`[UPDATE_ORDER_STATUS] Set __auditUserId property on order: ${userId}`);

    // Also set context using the utility (for object reference and ID-based lookup)
    AuditLogContext.setUserId(order, userId);
    this.logger.debug(`[UPDATE_ORDER_STATUS] Set AuditLogContext for order: ${userId}`);

    const savedOrder = await this.orderRepository.save(order);
    this.logger.debug(`[UPDATE_ORDER_STATUS] Order saved. Entity reference changed: ${savedOrder !== order}`);

    // Also set context on saved order in case entity reference changed
    // The ID-based fallback in AuditLogContext will help if reference changed
    AuditLogContext.setUserId(savedOrder, userId);
    this.logger.debug(`[UPDATE_ORDER_STATUS] Set AuditLogContext for savedOrder: ${userId}`);

    // Copy the temporary property to saved order if reference changed
    if (savedOrder !== order && (order as any).__auditUserId !== undefined) {
      (savedOrder as any).__auditUserId = (order as any).__auditUserId;
      this.logger.debug(`[UPDATE_ORDER_STATUS] Copied __auditUserId to savedOrder: ${userId}`);
    }

    return new ResponseDto(true, 'Status updated successfully', 200);
  }

  async returnInvoice(returnInvoiceDto: ReturnInvoiceDto) {
    const order = await this.orderRepository.findOne({
      where: { id: returnInvoiceDto.order_id },
      relations: ['order_items', 'order_items.product'],
    });
    if (!order) {
      throw new ResponseDto(
        false,
        `Order with id ${returnInvoiceDto.order_id} not found`,
        404,
      );
    }

    for (const item of returnInvoiceDto.items) {
      const orderItem = order.order_items.find(
        (detail) => detail.product_id === item.product_id,
      );

      if (!orderItem) {
        throw new ResponseDto(false, `Order item not found`, 404);
      }

      if (orderItem.is_returnable === false) {
        throw new ResponseDto(false, `Product with id ${item.product_id} is not returnable`, 400);
      }
    }

    const invoice = await this.invoiceService.returnInvoice(returnInvoiceDto);

    if (!invoice) {
      return new ResponseDto(false, 'Error generating return invoice', 400);
    }

    return new ResponseDto(true, 'Invoice Created Successfully', 200);
  }

  /**
   * Calculate similarity between two strings using Levenshtein distance
   * Returns a value between 0 (no similarity) and 1 (identical)
   */
  private calculateNameSimilarity(str1: string, str2: string): number {
    if (str1 === str2) return 1;
    if (str1.length === 0 || str2.length === 0) return 0;

    const matrix = Array(str2.length + 1).fill(null).map(() => Array(str1.length + 1).fill(null));

    for (let i = 0; i <= str1.length; i++) matrix[0][i] = i;
    for (let j = 0; j <= str2.length; j++) matrix[j][0] = j;

    for (let j = 1; j <= str2.length; j++) {
      for (let i = 1; i <= str1.length; i++) {
        const indicator = str1[i - 1] === str2[j - 1] ? 0 : 1;
        matrix[j][i] = Math.min(
          matrix[j][i - 1] + 1, // deletion
          matrix[j - 1][i] + 1, // insertion
          matrix[j - 1][i - 1] + indicator // substitution
        );
      }
    }

    const maxLength = Math.max(str1.length, str2.length);
    return (maxLength - matrix[str2.length][str1.length]) / maxLength;
  }

  private async findOrCreateShippingAddress(
    queryRunner: any,
    customer: Customer,
    shippingDto: any
  ): Promise<CustomerShippingAddress> {
    // Find existing address
    let shippingAddress = await queryRunner.manager.findOne(CustomerShippingAddress, {
      where: {
        customer: { id: customer.id },
        address1: shippingDto.address.address1,
        city: shippingDto.address.city,
        state: shippingDto.address.state,
        pincode: shippingDto.address.pincode,
        gps: shippingDto.address.gps,
      },
    });

    if (!shippingAddress) {
      // Create new address if not found
      shippingAddress = queryRunner.manager.create(CustomerShippingAddress, {
        ...shippingDto.address,
        customer,
        is_primary: false, // Don't auto-set as primary for reusable addresses
      });
      await queryRunner.manager.save(shippingAddress);
    }

    return shippingAddress;
  }

  async deliveryPartnerStatus(deliveryPartnerStatusDto: any) {
    try {
      const {
        order_id: delivery_reference_id,
        external_ref,
        old_status,
        new_status,
        status_history,
        rider: agent_details,
        timestamps,
        tracking_url,
        estimated_delivery_time,
        delay_reason,
        pickup_code,
        delivery_code,
        delivery_status: delivery_partner_status,
        is_reassignment,
        payment_status: incoming_payment_status,
        collected_by: incoming_collected_by,
      } = deliveryPartnerStatusDto.data;

      this.logger.log('Delivery partner status Initiated');

      let status = new_status;


      if (status === 'assigned' && !agent_details) {
        return new ResponseDto(false, 'Agent details are required for assigned status', 400);
      }
      if (status === 'cancelled' && !delay_reason) {
        return new ResponseDto(false, 'Rider cancelled the order. No need to update the status to buyer side', 400);
      }

      if (delivery_partner_status === 'reached_restaurant') {
        status = delivery_partner_status;
      }
      else if (delivery_partner_status === 'picked_up') {
        status = delivery_partner_status;
      }
      else if (delivery_partner_status === 'out_for_delivery' || delivery_partner_status === 'in_transit') {
        status = 'out_for_delivery';
      }

      // Find order by external_order_id
      const order = await this.orderRepository.findOne({
        where: { order_code: external_ref, order_through: 'tazty' }
      });

      if (!order) {
        return new ResponseDto(false, `Order with external_ref ${external_ref} not found`, 404);
      }

      // Find invoice by id
      const invoice = await this.invoiceRepository.findOne({
        where: {
          order: { id: order.id },
          type: 'bill',
          delivery_reference_id: delivery_reference_id
            ? String(delivery_reference_id)
            : undefined,
        },
      });

      if (!invoice) {
        return new ResponseDto(
          false,
          `Invoice with delivery reference id ${String(external_ref)} not found`,
          404,
        );
      }

      // Map delivery partner status to our invoice status
      const statusMapping: Record<string, string> = {
        'assigned': 'agent-assigned', // avail
        'agent-enroute-restaurant': 'agent-enroute-restaurant',
        'reached_restaurant': 'agent-arrived-restaurant', // avail
        'restaurant-delay': 'restaurant-delay',
        'picked_up': 'picked', // avail
        'agent-enroute-to-customer': 'agent-enroute-to-customer',
        'out_for_delivery': 'out-for-delivery',
        'agent-nearby': 'agent-nearby',
        'traffic-delay': 'traffic-delay',
        'weather-delay': 'weather-delay',
        'customer-delay': 'customer-delay',
        'operational-delay': 'operational-delay',
        'delivered': 'delivered', // avail
        'cancelled': 'cancelled',
      };

      const mappedStatus = statusMapping[status];
      this.logger.log('Mapped status : ' + mappedStatus);
      if (!mappedStatus) {
        return new ResponseDto(false, `Unknown delivery partner status: ${status}`, 400);
      }

      if (agent_details) {
        agent_details.status_history = status_history;
        console.log('agent_details.status_history', agent_details.status_history);
        agent_details.timestamps = timestamps;
      }

      const updateInvoice = await this.invoiceRepository.update(invoice.id, {
        delivery_reference_id: delivery_reference_id.toString(),
        pickup_code: pickup_code,
        delivery_code: delivery_code,
        tracking_id: tracking_url,
        agent_details: agent_details,
        status: invoice.status
      });

      console.log('updateInvoice', updateInvoice);

      if (mappedStatus === 'delivered' && order.payment_method?.toLowerCase() === 'cod' && incoming_payment_status === 'paid' && order.payment_status !== 'received') {
        const paymentUpdate: any = { payment_status: 'received' };
        if (incoming_collected_by) {
          paymentUpdate.collected_by = incoming_collected_by;
        }
        await this.orderRepository.update(order.id, paymentUpdate);
        this.logger.log(`COD order ${order.id} payment_status updated to received`);
      }
      const updatedInvoiceResponse = await this.invoiceService.updateInvoiceStatus(invoice.id, { status: mappedStatus }, null, is_reassignment);
      console.log('updatedInvoiceResponse', updatedInvoiceResponse);
      if (!updatedInvoiceResponse.success) {
        return new ResponseDto(false, updatedInvoiceResponse.message, updatedInvoiceResponse.statusCode, updatedInvoiceResponse.data);
      } else {
        return new ResponseDto(true, 'Delivery partner status updated successfully', 200, {
          order_id: order.id,
          invoice_id: invoice.id,
          status: mappedStatus
        });
      }
    } catch (error) {
      console.error('Error updating delivery partner status:', error);
      return new ResponseDto(false, error?.message || 'Failed to update delivery partner status', 500);
    }
  }

  async deliveryPartnerRiderStatus(deliveryPartnerRiderStatusDto: any) {
    console.log('deliveryPartnerRiderStatusDto: ', deliveryPartnerRiderStatusDto);
    try {
      const {
        order_id: delivery_reference_id,
        external_ref,
        rider: agent_details,
        timestamps,
        tracking_url,
        estimated_pickup_at,
        estimated_delivery_time,
        delay_reason,
        pickup_code,
        delivery_code,
        is_reassignment,
      } = deliveryPartnerRiderStatusDto.data;
      console.log('deliveryPartnerRiderStatusDto.data: ', deliveryPartnerRiderStatusDto.data);

      this.logger.log('Delivery partner rider status Initiated');

      let status: string | null = null;
      if (deliveryPartnerRiderStatusDto.event === 'rider.assigned') {
        status = 'assigned';
      }


      // Try to find order - first with order_through restriction, then without
      let order = await this.orderRepository.findOne({
        where: { order_code: external_ref, order_through: 'tazty' },
        relations: ['invoices', 'store'],
      });

      // If not found with 'tazty', try without order_through restriction
      if (!order) {
        this.logger.warn(`Order ${external_ref} not found with order_through='tazty', trying without restriction`);
        order = await this.orderRepository.findOne({
          where: { order_code: external_ref },
          relations: ['invoices', 'store'],
        });
      }

      if (!order) {
        this.logger.error(`Order with external_ref ${external_ref} not found in database`);
        return new ResponseDto(false, `Order with external_ref ${external_ref} not found`, 404);
      }

      // Build invoice where clause - make delivery_reference_id optional
      const invoiceWhere: any = {
        order: { id: order.id },
        type: 'bill',
      };

      // Only add delivery_reference_id condition if it's provided
      if (delivery_reference_id) {
        invoiceWhere.delivery_reference_id = String(delivery_reference_id);
        this.logger.log(`Looking for invoice with delivery_reference_id: ${delivery_reference_id}`);
      } else {
        this.logger.warn(`No delivery_reference_id provided in webhook, finding most recent bill invoice`);
      }

      // Find invoice - if multiple exist, get the most recent one
      const invoice = await this.invoiceRepository.findOne({
        where: invoiceWhere,
        order: { created_at: 'DESC' },
      });

      let invoiceToUse = invoice;

      if (!invoiceToUse) {
        this.logger.error(`Invoice not found for order ${order.id}, type: bill, delivery_reference_id: ${delivery_reference_id || 'null'}`);
        // Try to find any bill invoice for this order as fallback
        const fallbackInvoice = await this.invoiceRepository.findOne({
          where: {
            order: { id: order.id },
            type: 'bill',
          },
          order: { created_at: 'DESC' },
        });

        if (fallbackInvoice) {
          this.logger.warn(`Using fallback invoice ${fallbackInvoice.id} (delivery_reference_id: ${fallbackInvoice.delivery_reference_id || 'null'})`);
          // Update the fallback invoice with delivery_reference_id if provided
          if (delivery_reference_id && !fallbackInvoice.delivery_reference_id) {
            fallbackInvoice.delivery_reference_id = String(delivery_reference_id);
            await this.invoiceRepository.save(fallbackInvoice);
            this.logger.log(`Updated fallback invoice ${fallbackInvoice.id} with delivery_reference_id: ${delivery_reference_id}`);
          }
          invoiceToUse = fallbackInvoice;
        } else {
          return new ResponseDto(false, `Invoice with delivery reference id ${String(delivery_reference_id || 'null')} not found for order ${order.id}`, 404);
        }
      }

      agent_details.estimated_pickup_at = estimated_pickup_at;

      invoiceToUse.agent_details = agent_details;
      invoiceToUse.tracking_id = tracking_url;

      await this.invoiceRepository.save(invoiceToUse);
      this.logger.log(`Saved agent_details for invoice ${invoiceToUse.id}: ${JSON.stringify(agent_details)}`);

      // Map delivery partner status to our invoice status
      const statusMapping: Record<string, string> = {
        'assigned': 'agent-assigned', // avail
        'agent-enroute-restaurant': 'agent-assigned',
        'agent-arrived-restaurant': 'agent-assigned',
        'restaurant-delay': 'agent-assigned',
        'picked_up': 'picked', // avail
        'out-for-delivery': 'out-for-delivery',
        'agent-enroute-to-customer': 'out-for-delivery',
        'agent-nearby': 'out-for-delivery',
        'traffic-delay': 'out-for-delivery',
        'weather-delay': 'out-for-delivery',
        'customer-delay': 'out-for-delivery',
        'operational-delay': 'out-for-delivery',
        'delivered': 'delivered', // avail
        'cancelled': 'cancelled',
      };

      if (status) {
        const mappedStatus = statusMapping[status];
        this.logger.log(`Mapping status: ${status} -> ${mappedStatus} for invoice ${invoiceToUse.id}`);

        const updatedInvoice = await this.invoiceService.updateInvoiceStatus(invoiceToUse.id, { status: mappedStatus }, null, is_reassignment);

        if (updatedInvoice.success) {
          invoiceToUse.status = mappedStatus;
        } else {
          this.logger.error(`Failed to update invoice status: ${updatedInvoice.message}`);
          return new ResponseDto(false, updatedInvoice.message, updatedInvoice.statusCode);
        }

        await this.invoiceRepository.save(invoiceToUse);

        this.logger.log(`Successfully updated rider assignment for order ${order.order_code}, invoice ${invoiceToUse.id}, status: ${mappedStatus}`);
        return new ResponseDto(true, 'Delivery partner rider status updated successfully', 200, {
          order_id: order.id,
          invoice_id: invoiceToUse.id,
          status: mappedStatus
        });
      }
      return new ResponseDto(false, 'Delivery partner rider status not updated', 400);
    } catch (error) {
      console.error('Error updating delivery partner rider status:', error);
      return new ResponseDto(false, error?.message || 'Failed to update delivery partner rider status', 500);
    }
  }

  // async cancelByOrder(dto: UpdateOrderCancelDto) {
  //   const { external_order_id, cancel_code } = dto;

  //   const order = await this.orderRepository.findOne({
  //     where: { external_order_id },
  //     relations: ['order_items', 'invoices', 'store', 'store.config'],
  //   });

  //   if (!order) {
  //     return new ResponseDto(false, 'Order not found', 404);
  //   }

  //   if (order.status !== 'billed') {
  //     return new ResponseDto(
  //       false,
  //       `Order cannot be cancelled in ${order.status} state`,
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

  //     cancelReasonId = cancelReason.id;
  //   }

  //   const generatedCancelInvoice = await this.invoiceService.generate({
  //     order_id: order.id,
  //     type: 'cancel',
  //     cancel_reason_id: cancelReasonId,
  //     cancel_entire_order: true,
  //     items: [],
  //     preparation_time: order.preparation_time,
  //   });

  //   order.status = 'cancelled';

  //   for (const item of order.order_items) {
  //     item.cancelled_quantity = item.quantity;
  //   }

  //   await this.orderRepository.save(order);

  //   const billInvoice = await this.invoiceRepository.findOne({
  //     where: { order: { id: order.id }, type: 'bill' },
  //   });

  //   if (billInvoice?.id) {
  //     try {
  //       await this.invoiceService.createCancelShipment(billInvoice.id);
  //     } catch (err: any) {
  //       this.logger.warn(`Shiprocket/partner cancel failed for order ${order.id}: ${err?.message}`);
  //     }
  //   }

  //   return new ResponseDto(
  //     true,
  //     'Invoice cancelled successfully',
  //     200,
  //     {
  //       order,
  //       generated_cancel_invoice: generatedCancelInvoice,
  //     },
  //   );
  // }

  async cancelByOrder(dto: UpdateOrderCancelDto) {
    const { external_order_id, cancel_code, cancelled_by } = dto;
    console.log('cancelByOrder DTO:', dto);
    const order = await this.orderRepository.findOne({
      where: { external_order_id },
      relations: ['order_items', 'store', 'store.config'],
    });
    console.log('cancelByOrder DTO:', external_order_id);
    if (!order) {
      return new ResponseDto(false, 'Order not found', 404);
    }

    if (
      ['cancelled', 'completed'].includes(order.status) ||
      (order.payment_method !== 'cod' && order.status !== 'billed')
    ) {
      return new ResponseDto(
        false,
        `Order cannot be cancelled in ${order.status} state.`,
        400,
      );
    }

    let cancelReasonId: number | undefined;

    if (cancel_code) {
      const cancelReason = await this.orderCancelReasonRepository.findOne({
        where: { code: cancel_code },
      });
      if (!cancelReason) {
        return new ResponseDto(false, 'Invalid cancel reason', 400);
      }
      cancelReasonId = cancelReason.id;
    }

    const generatedCancelInvoice = await this.invoiceService.generate({
      order_id: order.id,
      type: 'cancel',
      cancel_reason_id: cancelReasonId,
      cancel_entire_order: true,
      items: [],
      preparation_time: order.preparation_time,
      is_from_buyer: cancelled_by === 'buyer',
    });

    order.status = 'cancelled';

    for (const item of order.order_items) {
      item.cancelled_quantity = item.quantity;
    }

    await this.orderRepository.save(order);

    const billInvoice = await this.invoiceRepository.findOne({
      where: { order: { id: order.id }, type: 'bill' },
    });

    if (billInvoice?.id) {
      try {
        await this.invoiceService.createCancelShipment(billInvoice.id);
      } catch (err: any) {
        this.logger.warn(
          `Shiprocket/partner cancel failed for order ${order.id}: ${err?.message}`,
        );
      }
    }

    return new ResponseDto(true, 'Invoice cancelled successfully', 200, {
      order,
      generated_cancel_invoice: generatedCancelInvoice,
    });
  }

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

  /**
   * Get count of cancelled orders that are NOT refunded
   */
  async getCancelledNonRefundedCount(
    organizationCode: string,
    storeId?: number,
    filters?: any,
  ): Promise<number> {
    const query = this.orderRepository
      .createQueryBuilder('order')
      .leftJoinAndSelect('order.invoices', 'invoice')
      .where('order.status = :status', { status: 'cancelled' })
      .andWhere('invoice.type = :invoiceType', { invoiceType: 'cancel' });

    if (storeId) {
      query.andWhere('order.storeId = :storeId', { storeId });
    }

    // Join with store to filter by organization code
    query
      .leftJoinAndSelect('order.store', 'store')
      .andWhere('store.organization_code = :organizationCode', {
        organizationCode,
      });

    // Exclude refunded orders
    query.andWhere(
      'invoice.payment_status NOT IN (:...refundedStatuses)',
      { refundedStatuses: ['refunded', 'partially_refunded'] },
    );

    // Apply search filter
    if (filters?.search && filters.search.length) {
      const terms = Array.isArray(filters.search) ? filters.search : [filters.search];
      // Exclude the base "cancelled" status term — this function already filters by status
      const userTerms = terms.filter((t: string) => t.toLowerCase() !== 'cancelled');
      query.leftJoin('order.customer', 'customer');
      userTerms.forEach((term: string, index: number) => {
        const search = `%${term.toLowerCase()}%`;
        query.andWhere(
          `(
            LOWER(CAST(order.order_code AS TEXT)) LIKE :cnt_search${index}
            OR LOWER(COALESCE(customer.name, '')) LIKE :cnt_search${index}
            OR LOWER(COALESCE(customer.phone, '')) LIKE :cnt_search${index}
            OR LOWER(store.name) LIKE :cnt_search${index}
            OR LOWER(order.payment_method) LIKE :cnt_search${index}
            OR LOWER(COALESCE(order.external_order_id, '')) LIKE :cnt_search${index}
          )`,
          { [`cnt_search${index}`]: search },
        );
      });
    }

    // Apply date range filter if provided
    if (filters?.date_range) {
      const { start, end } = this.getDateRange(filters.date_range);
      query.andWhere('order.created_at BETWEEN :start AND :end', {
        start,
        end,
      });
    }

    // Apply from_date and to_date filter if provided
    if (filters?.from_date && filters?.to_date) {
      const from = new Date(filters.from_date + 'T00:00:00Z');
      const to = new Date(filters.to_date + 'T23:59:59Z');
      query.andWhere('order.created_at BETWEEN :from AND :to', {
        from,
        to,
      });
    }

    // Count distinct orders (since multiple invoices could exist)
    const count = await query
      .select('COUNT(DISTINCT order.id)', 'count')
      .getRawOne();

    return parseInt(count.count, 10) || 0;
  }

  /**
   * Get count of cancelled orders that ARE refunded
   */
  async getCancelledRefundedCount(
    organizationCode: string,
    storeId?: number,
    filters?: any,
  ): Promise<number> {
    const query = this.orderRepository
      .createQueryBuilder('order')
      .leftJoinAndSelect('order.invoices', 'invoice')
      .where('order.status = :status', { status: 'cancelled' })
      .andWhere('invoice.type = :invoiceType', { invoiceType: 'cancel' })
      .andWhere(
        'invoice.payment_status IN (:...refundedStatuses)',
        { refundedStatuses: ['refunded', 'partially_refunded'] },
      );

    if (storeId) {
      query.andWhere('order.storeId = :storeId', { storeId });
    }

    // Join with store to filter by organization code
    query
      .leftJoinAndSelect('order.store', 'store')
      .andWhere('store.organization_code = :organizationCode', {
        organizationCode,
      });

    // Apply search filter
    if (filters?.search && filters.search.length) {
      const terms = Array.isArray(filters.search) ? filters.search : [filters.search];
      // Exclude the base "cancelled" status term — this function already filters by status
      const userTerms = terms.filter((t: string) => t.toLowerCase() !== 'cancelled');
      query.leftJoin('order.customer', 'customer');
      userTerms.forEach((term: string, index: number) => {
        const search = `%${term.toLowerCase()}%`;
        query.andWhere(
          `(
            LOWER(CAST(order.order_code AS TEXT)) LIKE :ref_search${index}
            OR LOWER(COALESCE(customer.name, '')) LIKE :ref_search${index}
            OR LOWER(COALESCE(customer.phone, '')) LIKE :ref_search${index}
            OR LOWER(store.name) LIKE :ref_search${index}
            OR LOWER(order.payment_method) LIKE :ref_search${index}
            OR LOWER(COALESCE(order.external_order_id, '')) LIKE :ref_search${index}
          )`,
          { [`ref_search${index}`]: search },
        );
      });
    }

    // Apply date range filter if provided
    if (filters?.date_range) {
      const { start, end } = this.getDateRange(filters.date_range);
      query.andWhere('order.created_at BETWEEN :start AND :end', {
        start,
        end,
      });
    }

    // Apply from_date and to_date filter if provided
    if (filters?.from_date && filters?.to_date) {
      const from = new Date(filters.from_date + 'T00:00:00Z');
      const to = new Date(filters.to_date + 'T23:59:59Z');
      query.andWhere('order.created_at BETWEEN :from AND :to', {
        from,
        to,
      });
    }

    // Count distinct orders (since multiple invoices could exist)
    const count = await query
      .select('COUNT(DISTINCT order.id)', 'count')
      .getRawOne();

    return parseInt(count.count, 10) || 0;
  }
}
