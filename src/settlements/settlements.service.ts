import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { CreateSettlementDto, CreateStoreSettlementDto, UpdateSettlementStatusDto, SettlementStatus } from './dto/create-settlement.dto';
import { UpdateSettlementDto } from './dto/update-settlement.dto';
import { InjectRepository } from '@nestjs/typeorm';
import { Settlement } from './entities/settlement.entity';
import { Brackets, DataSource, In, QueryRunner, Repository } from 'typeorm';
import { Order } from 'src/orders/entities/order.entity';
import { Store } from 'src/stores/entities/store.entity';
import { ResponseDto } from 'src/shared/response.dto';
import { AuditLog } from 'src/audit-logs/entities/audit-log.entity';
import { Invoice } from 'src/invoices/entities/invoice.entity';
import { InvoiceItem } from 'src/invoices/entities/invoice-item.entity';
import { StoreSettlementDetail } from './entities/store-settlement-details.entity';
import { StoreSettlement } from './entities/store-settlement.entity';
import { PdfService } from 'src/shared/utils/pdf.service';
import * as path from 'path';
import { OrderSettlement, SettledByType } from './entities/order-settlement.entity';
import { MailService } from 'src/shared/mail.service';
import * as XLSX from 'xlsx-js-style';
import * as fs from 'fs/promises';
import { Organization } from 'src/organization/entities/organization.entity';

@Injectable()
export class SettlementsService {
  private readonly logger = new Logger(SettlementsService.name);

  constructor(
    @InjectRepository(Settlement)
    private readonly settlementRepository: Repository<Settlement>,

    @InjectRepository(Order)
    private readonly orderRepository: Repository<Order>,

    @InjectRepository(Invoice)
    private readonly invoiceRepository: Repository<Invoice>,

    @InjectRepository(Store)
    private readonly storeRepository: Repository<Store>,

    @InjectRepository(InvoiceItem)
    private readonly invoiceItemRepository: Repository<InvoiceItem>,

    @InjectRepository(StoreSettlementDetail)
    private readonly storeSettlementDetailRepository: Repository<StoreSettlementDetail>,

    @InjectRepository(StoreSettlement)
    private readonly storeSettlementRepository: Repository<StoreSettlement>,

    @InjectRepository(OrderSettlement)
    private readonly orderSettlementRepository: Repository<OrderSettlement>,

    @InjectRepository(Organization)
    private readonly organizationRepository: Repository<Organization>,

    private readonly mailService: MailService,
    private readonly dataSource: DataSource,
  ) { }

  /**
   * Generate a unique settlement ID in the format: ORGCODE-YYYYMMDD-XXX
   * Example: TAZTY-20260206-014
   */
  private async generateSettlementId(organizationCode: string = 'TAZTY'): Promise<string> {
    const orgCode = (organizationCode || 'TAZTY').toUpperCase();
    const today = new Date();
    const dateStr = today.toISOString().split('T')[0].replace(/-/g, ''); // YYYYMMDD

    // Count settlements created today with the same org code
    const startOfDay = new Date(today);
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date(today);
    endOfDay.setHours(23, 59, 59, 999);

    const count = await this.storeSettlementRepository
      .createQueryBuilder('ss')
      .innerJoin('ss.store', 'store')
      .where('LOWER(store.organization_code) = LOWER(:orgCode)', { orgCode })
      .andWhere('ss.created_at >= :startOfDay', { startOfDay })
      .andWhere('ss.created_at <= :endOfDay', { endOfDay })
      .getCount();

    // Format sequence number with leading zeros (001, 002, etc.)
    const sequence = String(count + 1).padStart(3, '0');

    return `${orgCode}-${dateStr}-${sequence}`;
  }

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

  async getEligibleOrdersForSettlement(storeId?: number) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const tomorrow = new Date(today);
    tomorrow.setDate(today.getDate() + 1);

    const mainQB = this.orderRepository
      .createQueryBuilder('o')
      .leftJoin('o.order_items', 'oi')
      .innerJoin(
        qb => qb
          .select('al.order_id', 'order_id')
          .addSelect('al.updated_at', 'completed_at')
          .from(AuditLog, 'al')
          .where('al.type = :type', { type: 'order' })
          .andWhere('al.status IN (:...status)', { status: ['completed', 'cancelled'] }),
        'completed_orders_log',
        'completed_orders_log.order_id = o.id'
      )
      .where('o.status IN (:...status)', { status: ['completed', 'cancelled'] })

    const settledOrdersSubQuery = mainQB.subQuery()
      .select('1')
      .from('order_settlement', 'os')
      .where('os.orderId = o.id')
      .andWhere('os.settlement_status = :settledStatus')
      .getQuery();

    if (storeId) {
      mainQB.andWhere('o."storeId" = :storeId', { storeId });
    }

    const returnWindowSubQuery = mainQB.subQuery()
      .select('1')
      .from('order_item', 'oi_sub')
      .innerJoin('audit_log', 'al_sub', 'al_sub.order_id = oi_sub.order_id')
      .where('oi_sub.order_id = o.id')
      .andWhere('oi_sub.return_window IS NOT NULL')
      .andWhere('oi_sub.return_window > 0')
      .andWhere('al_sub.type = :type')
      .andWhere('al_sub.status IN (:...status)')
      .andWhere(`al_sub.updated_at + (oi_sub.return_window * interval '1 day') > NOW()`)
      .getQuery();

    const invoiceStatusSubQuery = mainQB.subQuery()
      .select('1')
      .from('invoice', 'inv_sub')
      .innerJoin('audit_log', 'al_inv', 'al_inv.invoice_id = inv_sub.id')
      .where('inv_sub.order_id = o.id')
      .andWhere('inv_sub.status IN (:...badStatuses)')
      .andWhere('al_inv.type = :invoiceType')
      .andWhere('al_inv.status IN (:...badStatuses)')
      .getQuery();

    const invoiceReturnWindowSubQuery = mainQB.subQuery()
      .select('1')
      .from('invoice_item', 'ii')
      .innerJoin('invoice', 'inv', 'inv.id = ii.invoice_id')
      .innerJoin('audit_log', 'al_inv', 'al_inv.invoice_id = inv.id')
      .where('inv.order_id = o.id')
      .andWhere('ii.return_window IS NOT NULL')
      .andWhere('ii.return_window > 0')
      .andWhere('al_inv.type = :invoiceType')
      .andWhere('al_inv.status IN (:...badStatuses)')
      .andWhere(`al_inv.updated_at + (ii.return_window * interval '1 day') > NOW()`)
      .getQuery();

    // ✅ NEW LOGIC: Include orders with pending order_settlement records OR orders that were settled (for re-settlement)
    const pendingOrderSettlementSubQuery = mainQB.subQuery()
      .select('1')
      .from('order_settlement', 'os_pending')
      .where('os_pending.orderId = o.id')
      .andWhere('os_pending.settlement_status = :pendingStatus')
      .getQuery();

    // Allow re-settlement: include orders even if they were previously settled
    const settledOrderSettlementSubQuery = mainQB.subQuery()
      .select('1')
      .from('order_settlement', 'os_settled')
      .where('os_settled.orderId = o.id')
      .andWhere('os_settled.settlement_status = :settledStatus')
      .getQuery();

    // Exclude orders already in settlement drafts/batches
    const ordersInSettlementSubQuery = mainQB.subQuery()
      .select('1')
      .from('store_settlement_detail', 'ssd')
      .where('ssd.orderId = o.id')
      .getQuery();

    mainQB
      .andWhere(`NOT EXISTS (${invoiceReturnWindowSubQuery})`)
      .andWhere(`NOT EXISTS (${returnWindowSubQuery})`)
      .andWhere(`NOT EXISTS (${invoiceStatusSubQuery})`)
      .andWhere(`NOT EXISTS (${ordersInSettlementSubQuery})`)
      .andWhere(`(EXISTS (${pendingOrderSettlementSubQuery}) OR EXISTS (${settledOrderSettlementSubQuery}))`)
      .setParameters({
        type: 'order',
        status: ['completed', 'cancelled'],
        invoiceType: 'invoice',
        badStatuses: ['rejected', 'return-delivered', 'liquidated'],
        settledStatus: 'settled',
        pendingStatus: 'pending',
      });

    const finalQuery = mainQB
      .select([
        'o.id AS order_id',
        'o.order_code AS order_code',
        'o.external_order_id AS external_order_id',
        'o.status AS order_status',
        'o.total_amount AS total_amount',
        'o.total_gross_amount AS total_gross_amount',
        'o.sub_total AS sub_total',
        'o.tax_amount AS tax_amount',
        'o.payment_method AS payment_method',
        'o.created_at AS order_created_at',
        'o."storeId" AS store_id',
        'o.shipping_charge AS shipping_charge',
        'o.tip_amount AS tip_amount',
        'o.platform_fee AS platform_fee',
        'o.platform_fee_tax AS platform_fee_tax',
        'o.delivery_fee_tax AS delivery_fee_tax',
        'o.order_through AS order_through',
        'o.buyer_app_settlement_config AS buyer_app_settlement_config',
        'oi.total_price AS item_amount',
      ]);

    // Debug (disabled in production): full SQL + parameters are very noisy
    // console.log('🔍 ELIGIBLE ORDERS SQL:', finalQuery.getSql());
    // console.log('🔍 PARAMETERS:', finalQuery.getParameters());

    const orderRows: any[] = await finalQuery.getRawMany();

    // console.log(`🔍 FOUND ${orderRows.length} eligible orders:`, orderRows.map(r => r.order_id));

    if (orderRows.length === 0) {
      return new ResponseDto(true, 'No eligible orders found', 200, { settlements: [] });
    }

    const eligibleOrderIds = [...new Set(orderRows.map(o => o.order_id))];

    // Fetch order_settlement records for store settlements
    const orderSettlements = await this.orderSettlementRepository.find({
      where: {
        order: { id: In(eligibleOrderIds) },
        settled_by_type: SettledByType.STORE,
      },
      relations: ['order'],
    });

    // Create a map of orderId -> order_settlement for quick lookup
    const orderSettlementMap = new Map(
      orderSettlements.map((os) => [os.order.id, os])
    );

    const invoiceQB = this.invoiceRepository
      .createQueryBuilder('inv')
      .innerJoin('audit_log', 'al', 'al.invoice_id = inv.id')
      .innerJoin('order', 'o', 'o.id = inv.order_id')
      .where('inv.order_id IN (:...orderIds)', { orderIds: eligibleOrderIds })
      .andWhere('al.type = :type', { type: 'invoice' })
      .andWhere('al.status IN (:...statuses)', {
        statuses: ['rejected', 'return-delivered', 'liquidated'],
      })
      .select([
        'inv.id AS invoice_id',
        'inv.status AS status',
        'inv.created_at AS created_at',
        'inv.order_id AS order_id',
        'o.order_code AS order_code',
        'o.external_order_id AS external_order_id',
        'o.total_amount AS total_amount',
        'o.total_gross_amount AS total_gross_amount',
        'o.payment_method AS payment_method',
        'o."storeId" AS store_id',
        'o.shipping_charge AS shipping_charge',
        'o.tip_amount AS tip_amount',
        'o.platform_fee AS platform_fee',
        'o.platform_fee_tax AS platform_fee_tax',
        'o.delivery_fee_tax AS delivery_fee_tax',
        'o.order_through AS order_through',
        'o.buyer_app_settlement_config AS buyer_app_settlement_config',
      ]);

    const returnedInvoiceItems = await this.invoiceItemRepository
      .createQueryBuilder('ii')
      .innerJoinAndSelect('ii.order_item', 'oi')
      .innerJoin('invoice', 'inv', 'inv.id = ii.invoice_id')
      .where('inv.order_id IN (:...orderIds)', { orderIds: eligibleOrderIds })
      .andWhere('inv.status IN (:...statuses)', {
        statuses: ['return-delivered', 'liquidated'],
      })
      .select([
        'ii.id AS invoice_item_id',
        'inv.order_id AS order_id',
        'oi.price AS price',
        'ii.quantity AS quantity',
      ])
      .getRawMany();

    const returnAdjustments = new Map<number, number>();

    for (const item of returnedInvoiceItems) {
      const amount = parseFloat(item.price) * parseInt(item.quantity, 10);
      const orderId = item.order_id;
      returnAdjustments.set(orderId, (returnAdjustments.get(orderId) || 0) + amount);
    }

    const invoiceRows: any[] = await invoiceQB.getRawMany();

    // Fetch store configs for all stores in the orders
    const storeIds = [...new Set(orderRows.map(o => o.store_id).filter(Boolean))];
    const stores = await this.storeRepository.find({
      where: { id: In(storeIds) },
      relations: ['config'],
    });
    const storeConfigMap = new Map(stores.map(s => [s.id, s.config?.order_commission_percentage ?? 8]));

    // Helper function to calculate settlement breakdown
    const calculateBreakdown = (orderData: any) => {
      // console.log('📊 calculateBreakdown called for order:', orderData.order_id, orderData);

      // Check if order is cancelled - if so, return all zeros
      const isCancelled = orderData.order_status === 'cancelled' || orderData.status === 'cancelled';
      if (isCancelled) {
        // console.log('🚫 Order is cancelled - returning all zero amounts');
        return {
          productValue: 0,
          deliveryCharge: 0,
          deliveryGst: 0,
          tipAmount: 0,
          platformCommission: 0,
          commissionGst: 0,
          tcs: 0,
          paymentGateway: 0,
          paymentGatewayGst: 0,
          buyerAppFee: 0,
          settlementAmount: 0,
        };
      }

      const totalCustomerPayment = parseFloat(orderData.total_amount || '0');
      const deliveryChargesInclusive = parseFloat(orderData.shipping_charge || '0');
      const tipAmount = parseFloat(orderData.tip_amount || '0');
      // Product subtotal (tax-free product value) - base for commission calculation
      const productSubtotal = parseFloat(orderData.sub_total || '0');
      // Product GST (CGST + SGST) - stored separately
      const productGst = parseFloat(orderData.tax_amount || '0');
      const isCODPayment = orderData.payment_method === 'cash' || orderData.payment_method === 'cod';

      // console.log('💰 Calculation inputs:', {
      //   totalCustomerPayment,
      //   productSubtotal,
      //   productGst,
      //   deliveryChargesInclusive,
      //   tipAmount,
      //   isCODPayment
      // });

      // Calculate delivery charges excluding GST
      const deliveryCharges = deliveryChargesInclusive / 1.18;
      const deliveryGst = deliveryChargesInclusive - deliveryCharges;

      // Platform commission from store config (default 8% if no store config)
      // Commission calculated on tax-free product subtotal
      const commissionRate = storeConfigMap.get(orderData.store_id) ?? 8;
      const platformCommission = (productSubtotal * commissionRate) / 100;

      // Commission GST (18% on commission)
      const commissionGst = (platformCommission * 18) / 100;

      // TCS (1% of tax-free product subtotal)
      const tcs = (productSubtotal * 1) / 100;

      // ONDC Buyer App Finder Fee (if applicable) - on tax-free subtotal
      let buyerAppFee = 0;
      if (orderData.buyer_app_settlement_config &&
          orderData.buyer_app_settlement_config.buyer_app_finder_fee_type === 'percent') {
        buyerAppFee = (productSubtotal * parseFloat(orderData.buyer_app_settlement_config.buyer_app_finder_fee_amount)) / 100;
      }

      // Payment gateway charges (1.5% if not COD)
      const paymentGatewayRate = isCODPayment ? 0 : 1.5;
      const paymentGateway = (totalCustomerPayment * paymentGatewayRate) / 100;
      const paymentGatewayGst = (paymentGateway * 18) / 100;

      // Store settlement amount calculation
      // Store payout = Product Subtotal (tax-free) + Product GST - Deductions
      const sellerTotalDeductions = platformCommission + commissionGst + tcs;
      const settlementAmount = productSubtotal + productGst - sellerTotalDeductions;
      
      // Product value for display (subtotal + GST) - for backward compatibility in response
      const productValue = productSubtotal + productGst;

      const breakdown = {
        productValue: parseFloat(productValue.toFixed(2)), // Subtotal + GST for display
        productSubtotal: parseFloat(productSubtotal.toFixed(2)), // Tax-free subtotal
        productGst: parseFloat(productGst.toFixed(2)), // Product GST
        deliveryCharge: parseFloat(deliveryCharges.toFixed(2)),
        deliveryGst: parseFloat(deliveryGst.toFixed(2)),
        tipAmount: parseFloat(tipAmount.toFixed(2)),
        platformCommission: parseFloat(platformCommission.toFixed(2)),
        commissionGst: parseFloat(commissionGst.toFixed(2)),
        tcs: parseFloat(tcs.toFixed(2)),
        paymentGateway: parseFloat(paymentGateway.toFixed(2)),
        paymentGatewayGst: parseFloat(paymentGatewayGst.toFixed(2)),
        buyerAppFee: parseFloat(buyerAppFee.toFixed(2)),
        settlementAmount: parseFloat(settlementAmount.toFixed(2)),
      };

      // console.log('✅ Breakdown calculated:', breakdown);
      return breakdown;
    };

    const orderAggregationMap = new Map<number, {
      source: string;
      order_id: number;
      order_code?: string;
      external_order_id?: string;
      amount: number;
      status: string;
      payment_method: string;
      created_at: Date;
      gross_amount: number;
      total_gross_amount?: number; // ✅ Add total_gross_amount to response
      platform_fee?: number;
      platform_fee_tax?: number;
      delivery_fee_tax?: number;
      breakdown?: any;
      order_settlement?: {
        commission_amount: number;
        tax_amount: number;
        net_payout: number;
        tcs_amount: number;
        gross: number;
      } | null;
    }>();

    for (const orderItem of orderRows) {
      const orderId = orderItem.order_id;
      const amount = parseFloat(orderItem.total_amount || '0');

      if (!orderAggregationMap.has(orderId)) {
        // Check if order is cancelled
        const isCancelled = orderItem.order_status === 'cancelled';

        // Calculate breakdown for this order
        const breakdown = calculateBreakdown(orderItem);

        // Get order_settlement record for this order (store settlement)
        const orderSettlement = orderSettlementMap.get(orderId);

        // Get order_code and external_order_id from query result (orderItem) - these come directly from the orders table
        // The field names from getRawMany() match the AS clause in the SELECT statement
        const orderCode = orderItem.order_code || orderSettlement?.order?.order_code;
        const externalOrderId = orderItem.external_order_id || orderSettlement?.order?.external_order_id || null;
        
        // Get platform fee and taxes from order relation if available (preferred), otherwise from query result
        // TypeORM loads all fields by default when using relations, so order.platform_fee should be available
        const platformFeeFromOrder = orderSettlement?.order?.platform_fee;
        const platformFeeTaxFromOrder = orderSettlement?.order?.platform_fee_tax;
        const deliveryFeeTaxFromOrder = orderSettlement?.order?.delivery_fee_tax;
        const totalGrossAmountFromOrder = orderSettlement?.order?.total_gross_amount;
        
        const platformFee = (platformFeeFromOrder !== undefined && platformFeeFromOrder !== null)
          ? parseFloat(platformFeeFromOrder.toString())
          : parseFloat(orderItem.platform_fee?.toString() || '0');
        const platformFeeTax = (platformFeeTaxFromOrder !== undefined && platformFeeTaxFromOrder !== null)
          ? parseFloat(platformFeeTaxFromOrder.toString())
          : parseFloat(orderItem.platform_fee_tax?.toString() || '0');
        const deliveryFeeTax = (deliveryFeeTaxFromOrder !== undefined && deliveryFeeTaxFromOrder !== null)
          ? parseFloat(deliveryFeeTaxFromOrder.toString())
          : parseFloat(orderItem.delivery_fee_tax?.toString() || '0');
        
        // ✅ Use order.total_gross_amount for gross amount (preferred from order relation, then query result, then fallback)
        // For cancelled orders, still show total_gross_amount (not zero) - only net_payout should be zero
        const orderGrossAmount = (totalGrossAmountFromOrder !== undefined && totalGrossAmountFromOrder !== null)
          ? parseFloat(totalGrossAmountFromOrder.toString())
          : parseFloat(orderItem.total_gross_amount?.toString() || '0') || 0;
        let grossAmountForOrder = 0;
        if (orderGrossAmount > 0) {
          grossAmountForOrder = orderGrossAmount;
        } else {
          // Fallback to total_amount - tip_amount if total_gross_amount is not available
          const totalOrderAmount = parseFloat(orderItem.total_amount?.toString() || '0') || 0;
          const tipAmount = parseFloat(orderItem.tip_amount?.toString() || '0') || 0;
          grossAmountForOrder = Math.max(0, totalOrderAmount - tipAmount);
        }

        // Debug: Log first order to verify fields are present
        // if (orderAggregationMap.size === 0) {
        //   console.log('🔍 First order item fields:', {
        //     order_id: orderItem.order_id,
        //     order_code: orderItem.order_code,
        //     external_order_id: orderItem.external_order_id,
        //     has_order_settlement: !!orderSettlement,
        //     has_order: !!orderSettlement?.order,
        //     order_id_from_relation: orderSettlement?.order?.id,
        //     platform_fee_from_query: orderItem.platform_fee,
        //     platform_fee_from_order_raw: platformFeeFromOrder,
        //     platform_fee_from_order_type: typeof platformFeeFromOrder,
        //     platform_fee_final: platformFee,
        //     platform_fee_tax_from_order_raw: platformFeeTaxFromOrder,
        //     platform_fee_tax_final: platformFeeTax,
        //     delivery_fee_tax_from_order_raw: deliveryFeeTaxFromOrder,
        //     delivery_fee_tax_final: deliveryFeeTax,
        //     total_gross_amount_from_query: orderItem.total_gross_amount,
        //     total_gross_amount_from_order: totalGrossAmountFromOrder,
        //     gross_amount_final: grossAmountForOrder,
        //     is_cancelled: isCancelled,
        //     order_keys: orderSettlement?.order ? Object.keys(orderSettlement.order) : []
        //   });
        // }

        // ✅ For cancelled orders, set net_payout to 0, otherwise use order_settlement value
        const netPayout = isCancelled ? 0 : (orderSettlement ? parseFloat(orderSettlement.net_payout?.toString() || '0') : 0);

        orderAggregationMap.set(orderId, {
          source: 'order',
          order_id: orderId,
          order_code: orderCode,
          external_order_id: externalOrderId,
          amount: breakdown.settlementAmount,
          status: orderItem.order_status,
          payment_method: orderItem.payment_method,
          created_at: orderItem.order_created_at,
          gross_amount: 0, // Will be set below based on order status
          total_gross_amount: grossAmountForOrder, // ✅ Include total_gross_amount in response
          platform_fee: platformFee,
          platform_fee_tax: platformFeeTax,
          delivery_fee_tax: deliveryFeeTax,
          breakdown: breakdown,
          order_settlement: orderSettlement ? {
            commission_amount: isCancelled ? 0 : parseFloat(orderSettlement.commission_amount?.toString() || '0'),
            tax_amount: isCancelled ? 0 : parseFloat(orderSettlement.tax_amount?.toString() || '0'),
            net_payout: netPayout, // ✅ Set to 0 for cancelled orders
            tcs_amount: isCancelled ? 0 : parseFloat(orderSettlement.tcs_amount?.toString() || '0'),
            gross: grossAmountForOrder, // ✅ Use order.total_gross_amount for gross (shows actual amount even for cancelled)
          } : null,
        });
      }

      const entry = orderAggregationMap.get(orderId)!;
      if (orderItem.order_status === 'completed') {
        // ✅ Use order.total_gross_amount instead of total_amount
        const orderGrossAmount = parseFloat(orderItem.total_gross_amount?.toString() || '0') || 0;
        if (orderGrossAmount > 0) {
          entry.gross_amount = orderGrossAmount;
        } else {
          // Fallback to total_amount - tip_amount if total_gross_amount is not available
          const totalOrderAmount = parseFloat(orderItem.total_amount?.toString() || '0') || 0;
          const tipAmount = parseFloat(orderItem.tip_amount?.toString() || '0') || 0;
          entry.gross_amount = Math.max(0, totalOrderAmount - tipAmount);
        }
      } else if (orderItem.order_status === 'cancelled') {
        // ✅ For cancelled orders: show total_gross_amount for order amount, but net_payout should be zero
        // Order amount (gross_amount) should still show the total_gross_amount
        const orderGrossAmount = parseFloat(orderItem.total_gross_amount?.toString() || '0') || 0;
        if (orderGrossAmount > 0) {
          entry.gross_amount = orderGrossAmount;
        } else {
          // Fallback to total_amount - tip_amount if total_gross_amount is not available
          const totalOrderAmount = parseFloat(orderItem.total_amount?.toString() || '0') || 0;
          const tipAmount = parseFloat(orderItem.tip_amount?.toString() || '0') || 0;
          entry.gross_amount = Math.max(0, totalOrderAmount - tipAmount);
        }
        // Only net_payout should be zero for cancelled orders
        if (entry.order_settlement) {
          entry.order_settlement.net_payout = 0;
        }
      }
    }

    for (const invoiceItem of invoiceRows) {
      const orderId = invoiceItem.order_id;
      const invoiceAmount = parseFloat(invoiceItem.total_amount || '0');

      if (!orderAggregationMap.has(orderId)) {
        // Get order_settlement record first to check order status
        const orderSettlement = orderSettlementMap.get(orderId);
        
        // Check if order is cancelled (check both invoice status and order status from relation)
        const isCancelled = invoiceItem.status === 'cancelled' || 
                           orderSettlement?.order?.status === 'cancelled';

        // Calculate breakdown for this invoice order
        const breakdown = calculateBreakdown(invoiceItem);

        // Get order_code and external_order_id from query result (invoiceItem) - these come directly from the orders table
        const orderCode = invoiceItem.order_code || orderSettlement?.order?.order_code;
        const externalOrderId = invoiceItem.external_order_id || orderSettlement?.order?.external_order_id;

        // Get platform fee and taxes from order relation if available (preferred), otherwise from query result
        const platformFeeFromOrder = orderSettlement?.order?.platform_fee;
        const platformFeeTaxFromOrder = orderSettlement?.order?.platform_fee_tax;
        const deliveryFeeTaxFromOrder = orderSettlement?.order?.delivery_fee_tax;
        const totalGrossAmountFromOrder = orderSettlement?.order?.total_gross_amount;
        
        const platformFee = (platformFeeFromOrder !== undefined && platformFeeFromOrder !== null)
          ? parseFloat(platformFeeFromOrder.toString())
          : parseFloat(invoiceItem.platform_fee?.toString() || '0');
        const platformFeeTax = (platformFeeTaxFromOrder !== undefined && platformFeeTaxFromOrder !== null)
          ? parseFloat(platformFeeTaxFromOrder.toString())
          : parseFloat(invoiceItem.platform_fee_tax?.toString() || '0');
        const deliveryFeeTax = (deliveryFeeTaxFromOrder !== undefined && deliveryFeeTaxFromOrder !== null)
          ? parseFloat(deliveryFeeTaxFromOrder.toString())
          : parseFloat(invoiceItem.delivery_fee_tax?.toString() || '0');

        // ✅ Use order.total_gross_amount for gross amount (preferred from order relation, then query result, then fallback)
        // For cancelled orders, still show total_gross_amount (not zero) - only net_payout should be zero
        const orderGrossAmount = (totalGrossAmountFromOrder !== undefined && totalGrossAmountFromOrder !== null)
          ? parseFloat(totalGrossAmountFromOrder.toString())
          : parseFloat(invoiceItem.total_gross_amount?.toString() || '0') || 0;
        let grossAmountForOrder = 0;
        if (orderGrossAmount > 0) {
          grossAmountForOrder = orderGrossAmount;
        } else {
          // Fallback to total_amount - tip_amount if total_gross_amount is not available
          const totalOrderAmount = parseFloat(invoiceItem.total_amount?.toString() || '0') || 0;
          const tipAmount = parseFloat(invoiceItem.tip_amount?.toString() || '0') || 0;
          grossAmountForOrder = Math.max(0, totalOrderAmount - tipAmount);
        }

        // ✅ For cancelled orders, set net_payout to 0, otherwise use order_settlement value
        const netPayout = isCancelled ? 0 : (orderSettlement ? parseFloat(orderSettlement.net_payout?.toString() || '0') : 0);

        orderAggregationMap.set(orderId, {
          source: 'invoice',
          order_id: orderId,
          order_code: orderCode,
          external_order_id: externalOrderId,
          amount: breakdown.settlementAmount,
          status: invoiceItem.status,
          payment_method: invoiceItem.payment_method,
          created_at: invoiceItem.created_at,
          gross_amount: 0, // Will be set below based on invoice status
          total_gross_amount: grossAmountForOrder, // ✅ Include total_gross_amount in response
          platform_fee: platformFee,
          platform_fee_tax: platformFeeTax,
          delivery_fee_tax: deliveryFeeTax,
          breakdown: breakdown,
          order_settlement: orderSettlement ? {
            commission_amount: isCancelled ? 0 : parseFloat(orderSettlement.commission_amount?.toString() || '0'),
            tax_amount: isCancelled ? 0 : parseFloat(orderSettlement.tax_amount?.toString() || '0'),
            net_payout: netPayout, // ✅ Set to 0 for cancelled orders
            tcs_amount: isCancelled ? 0 : parseFloat(orderSettlement.tcs_amount?.toString() || '0'),
            gross: grossAmountForOrder, // ✅ Use order.total_gross_amount for gross (shows actual amount even for cancelled)
          } : null,
        });
      }

      const entry = orderAggregationMap.get(orderId)!;
      const orderSettlement = orderSettlementMap.get(orderId);

      // Check if order is cancelled
      const isCancelled = invoiceItem.status === 'cancelled' || 
                         orderSettlement?.order?.status === 'cancelled';

      if (isCancelled) {
        // ✅ For cancelled orders: show total_gross_amount for order amount, but net_payout should be zero
        // Order amount (gross_amount) should still show the total_gross_amount
        const orderGrossAmount = parseFloat(invoiceItem.total_gross_amount?.toString() || '0') || 0;
        if (orderGrossAmount > 0) {
          entry.gross_amount = orderGrossAmount;
        } else {
          // Fallback to total_amount if total_gross_amount is not available
        entry.gross_amount = invoiceAmount;
        }
        // Only net_payout should be zero for cancelled orders
        if (entry.order_settlement) {
          entry.order_settlement.net_payout = 0;
        }
      } else if (invoiceItem.status === 'rejected') {
        // ✅ Use order.total_gross_amount instead of total_amount
        const orderGrossAmount = parseFloat(invoiceItem.total_gross_amount?.toString() || '0') || 0;
        if (orderGrossAmount > 0) {
          entry.gross_amount = orderGrossAmount;
        } else {
          // Fallback to total_amount if total_gross_amount is not available
          entry.gross_amount = invoiceAmount;
        }
      } else if (
        invoiceItem.status === 'return-delivered' ||
        invoiceItem.status === 'liquidated'
      ) {
        for (const [orderId, adjustment] of returnAdjustments.entries()) {
          if (orderAggregationMap.has(orderId)) {
            const entry = orderAggregationMap.get(orderId)!;
            // ✅ Use order.total_gross_amount instead of total_amount
            const orderGrossAmount = parseFloat(invoiceItem.total_gross_amount?.toString() || '0') || 0;
            if (orderGrossAmount > 0) {
              entry.gross_amount = orderGrossAmount - adjustment;
            } else {
              // Fallback to total_amount - adjustment if total_gross_amount is not available
            entry.gross_amount = invoiceItem.total_amount - adjustment;
            }
          }
        }
      }
    }

    const settlements = Array.from(orderAggregationMap.values());

    // console.log('📦 Total settlements to return:', settlements.length);
    // if (settlements.length > 0) {
    //   console.log('🔍 First settlement (full):', JSON.stringify(settlements[0], null, 2));
    //   console.log('✅ First settlement has breakdown?', !!settlements[0]?.breakdown);
    //   const cancelledOrders = settlements.filter(s => s.status === 'cancelled');
    //   if (cancelledOrders.length > 0) {
    //     console.log('🚫 Cancelled orders found:', cancelledOrders.length);
    //     cancelledOrders.forEach((order, idx) => {
    //       console.log(`🚫 Cancelled order ${idx + 1}:`, {
    //         order_id: order.order_id,
    //         order_code: order.order_code,
    //         gross_amount: order.gross_amount,
    //         total_gross_amount: order.total_gross_amount,
    //         net_payout: order.order_settlement?.net_payout,
    //         status: order.status
    //       });
    //     });
    //   }
    // }

    return new ResponseDto(
      true,
      'Settlement data fetched successfully',
      200,
      { settlements }
    );
  }

  async getStoreSettlements(
    storeId?: number,
    status?: string,
    page: number = 1,
    limit: number = 10,
    includeVoided: boolean = false,
    invoiceNo?: string,
    orgCode?: string,
  ) {
    const queryBuilder = this.storeSettlementRepository
      .createQueryBuilder('ss')
      .leftJoinAndSelect('ss.store', 'store')
      .where('LOWER(store.organization_code) = LOWER(:orgCode)', { orgCode })
      .leftJoinAndSelect('store.bankDetail', 'bankDetail')
      .leftJoinAndSelect('store.config', 'config')
      .leftJoinAndSelect('ss.details', 'details')
      .leftJoinAndSelect('details.order', 'order')
      .addSelect('COALESCE(ss.settled_at, ss.created_at)', 'ss_sort_date')
      .orderBy('ss_sort_date', 'DESC');

    if (storeId) {
      queryBuilder.andWhere('ss.storeId = :storeId', { storeId });
    }

    const trimmedInvoice = invoiceNo?.trim();
    if (trimmedInvoice) {
      const invLike = `%${trimmedInvoice}%`;
      queryBuilder.andWhere(
        new Brackets((qb) => {
          qb.where('ss.settlement_id ILIKE :invLike', { invLike })
            .orWhere('CAST(ss.id AS text) LIKE :invLike', { invLike })
            .orWhere("CONCAT('S-', CAST(ss.id AS text)) ILIKE :invLike", {
              invLike,
            });
        }),
      );
    }

    if (status && status.toLowerCase() !== 'all') {
      const statusLower = status.toLowerCase();
      if (statusLower === 'voided') {
        // Show voided only when explicitly filtering by voided AND includeVoided is true (for Settlement Drafts)
        // For Recent Settlements (includeVoided=false), voided will never show even if status="voided"
        if (includeVoided) {
          queryBuilder.andWhere('LOWER(ss.settlement_status) = LOWER(:status)', { status });
        } else {
          // If includeVoided is false, return empty results when filtering by voided (for Recent Settlements)
          queryBuilder.andWhere('1 = 0'); // Always false condition
        }
      } else {
        // For all other statuses (draft, invoiced, settled, etc.), show only that status (exclude voided)
        queryBuilder.andWhere('LOWER(ss.settlement_status) = LOWER(:status)', { status });
      }
    } else {
      // When no status filter is provided (undefined) or status is "all", exclude voided settlements
      // This ensures voided settlements don't appear in recent settlements or mobile apps
      queryBuilder.andWhere('LOWER(ss.settlement_status) != LOWER(:voidedStatus)', { voidedStatus: 'voided' });
    }

    // Debug logging (disabled in production)
    // console.log(`🔍 getStoreSettlements - storeId: ${storeId}, status: ${status}, page: ${page}, limit: ${limit}`);
    // console.log(`🔍 SQL Query: ${queryBuilder.getSql()}`);
    // console.log(`🔍 Parameters: ${JSON.stringify(queryBuilder.getParameters())}`);

    const [settlements, total] = await queryBuilder
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    // console.log(`🔍 Found ${settlements.length} settlements (total: ${total})`);
    // if (settlements.length > 0) {
    //   console.log(`🔍 Settlement statuses: ${settlements.map(s => s.settlement_status).join(', ')}`);
    // }

    // ✅ NEW: Fetch order_settlement records for all orders in settlements
    const allOrderIds: number[] = [];
    settlements.forEach(s => {
      s.details?.forEach(d => {
        if (d.order?.id) {
          allOrderIds.push(d.order.id);
        }
      });
    });

    const orderSettlements = allOrderIds.length > 0
      ? await this.orderSettlementRepository.find({
          where: { order: { id: In(allOrderIds) }, settled_by_type: SettledByType.STORE },
          relations: ['order'],
        })
      : [];

    const orderSettlementMap = new Map(
      orderSettlements.map(os => [os.order.id, os])
    );

    // ✅ Attach order_settlement to each detail and update settle_amount
    settlements.forEach(s => {
      const isDraft = (s.settlement_status || '').toLowerCase() === 'draft';
      let totalSettlementAmount = 0;
      let totalGrossAmount = 0;

      s.details?.forEach(d => {
        if (d.order?.id) {
          const os = orderSettlementMap.get(d.order.id);
          if (os) {
            // ✅ Use order_settlement.net_payout as the authoritative settle_amount
            const correctSettleAmount = parseFloat(os.net_payout?.toString() || '0');
            
            // Update settle_amount in the detail object (for API response)
            d.settle_amount = correctSettleAmount;
            
            // ✅ Use order.total_gross_amount for order amount and gross amount
            // If total_gross_amount is not available, fallback to total_amount - tip_amount
            const orderGrossAmount = parseFloat(d.order.total_gross_amount?.toString() || '0') || 0;
            let grossAmountForOrder = 0;
            if (orderGrossAmount > 0) {
              grossAmountForOrder = orderGrossAmount;
            } else {
              const totalOrderAmount = parseFloat(d.order.total_amount?.toString() || '0') || 0;
              const tipAmount = parseFloat(d.order.tip_amount?.toString() || '0') || 0;
              grossAmountForOrder = Math.max(0, totalOrderAmount - tipAmount);
            }
            
            // Attach full order_settlement for reference with invoice-matching values
            (d as any).order_settlement = {
              net_payout: parseFloat(os.net_payout?.toString() || '0'),
              commission_amount: parseFloat(os.commission_amount?.toString() || '0'),
              tax_amount: parseFloat(os.tax_amount?.toString() || '0'),
              tcs_amount: parseFloat(os.tcs_amount?.toString() || '0'),
              gross: grossAmountForOrder, // ✅ Use order.total_gross_amount for gross amount
              gross_original: parseFloat(os.gross?.toString() || '0'), // Keep original for reference
            };

            // Recalculate totals
            // ✅ Gross amount should always reflect order.total_gross_amount (even for cancelled orders)
            // ✅ Net payout/settlement amount should exclude cancelled orders
            totalGrossAmount += grossAmountForOrder;
            if (d.order.status !== 'cancelled') {
              totalSettlementAmount += correctSettleAmount;
            }
          } else {
            // Fallback: If order_settlement doesn't exist, still calculate gross amount using order.total_gross_amount
            const orderGrossAmount = parseFloat(d.order.total_gross_amount?.toString() || '0') || 0;
            let grossAmountForOrder = 0;
            if (orderGrossAmount > 0) {
              grossAmountForOrder = orderGrossAmount;
            } else {
              const totalOrderAmount = parseFloat(d.order.total_amount?.toString() || '0') || 0;
              const tipAmount = parseFloat(d.order.tip_amount?.toString() || '0') || 0;
              grossAmountForOrder = Math.max(0, totalOrderAmount - tipAmount);
            }

            // Attach order_settlement with gross amount even if order_settlement doesn't exist
            (d as any).order_settlement = {
              gross: grossAmountForOrder, // ✅ Use order.total_gross_amount for gross amount
            };

            // Recalculate totals
            totalGrossAmount += grossAmountForOrder;
            if (d.order.status !== 'cancelled') {
              // Use settle_amount from detail if available
              totalSettlementAmount += parseFloat(d.settle_amount?.toString() || '0');
            }
          }
        }
      });

      // ✅ Update settlement totals to match order_settlement.net_payout
      s.settlement_amount = totalSettlementAmount;
      s.gross_amount = totalGrossAmount;

      // ✅ Calculate grand_sub_total for this settlement: sum of all order.sub_total values (only orders with status="completed")
      let grandSubTotal = 0;
      s.details?.forEach(d => {
        if (d.order?.sub_total && d.order?.status === 'completed') {
          const subtotal = parseFloat(d.order.sub_total.toString() || '0');
          grandSubTotal += subtotal;
        }
      });
      // Add grand_sub_total to the settlement object
      (s as any).grand_sub_total = parseFloat(grandSubTotal.toFixed(2));
    });

    return new ResponseDto(
      true,
      'Store settlements retrieved successfully',
      200,
      {
        settlements,
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      }
    );
  }

  async storeSettlementCreate(storeSettlementCreate: CreateStoreSettlementDto, user?: any, queryRunner?: QueryRunner) {
    // Use queryRunner-scoped repositories if available (for transaction participation)
    const storeRepo = queryRunner?.manager.getRepository(Store) ?? this.storeRepository;
    const orderRepo = queryRunner?.manager.getRepository(Order) ?? this.orderRepository;
    const orderSettlementRepo = queryRunner?.manager.getRepository(OrderSettlement) ?? this.orderSettlementRepository;
    const settlementRepo = queryRunner?.manager.getRepository(StoreSettlement) ?? this.storeSettlementRepository;
    const settlementDetailRepo = queryRunner?.manager.getRepository(StoreSettlementDetail) ?? this.storeSettlementDetailRepository;

    const store = await storeRepo.findOne({
      where: { id: storeSettlementCreate.storeId },
      relations: ['config'],
    });
    if (!store) {
      throw new NotFoundException(`Store with id ${storeSettlementCreate.storeId} not found`);
    }

    // ✅ Validate organization_code is 'tazty' (case-insensitive)
    const storeOrgCode = store.organization_code?.toLowerCase();
    if (storeOrgCode !== 'tazty') {
      throw new BadRequestException(
        `Settlements can only be processed for stores with organization_code 'tazty'. ` +
        `Store ${store.id} (${store.name}) has organization_code '${store.organization_code}'`
      );
    }

    // Get commission rate from store config, default to 8% if not set
    const commissionRate = Number(store.config?.order_commission_percentage ?? 8);

    const orderIds = storeSettlementCreate.details?.map((d) => d.orderId) || [];
    if (orderIds.length === 0) {
      throw new BadRequestException('No order IDs provided in details');
    }

    const orders = await orderRepo.find({
      where: { id: In(orderIds) },
    });

    if (orders.length !== orderIds.length) {
      const foundIds = orders.map((o) => o.id);
      const missingIds = orderIds.filter((id) => !foundIds.includes(id));
      throw new NotFoundException(`Orders not found: ${missingIds.join(', ')}`);
    }

    // Query order settlements - filter for STORE type settlements only
    let orderSettlements: OrderSettlement[];
    if (queryRunner) {
      orderSettlements = await queryRunner.manager
        .createQueryBuilder(OrderSettlement, 'os')
        .leftJoinAndSelect('os.order', 'order')
        .where('order.id IN (:...orderIds)', { orderIds })
        .andWhere('os.settled_by_type = :type', { type: 'store' })
        .getMany();
    } else {
      orderSettlements = await this.orderSettlementRepository
        .createQueryBuilder('os')
        .leftJoinAndSelect('os.order', 'order')
        .where('order.id IN (:...orderIds)', { orderIds })
        .andWhere('os.settled_by_type = :type', { type: 'store' })
        .getMany();
    }

    // ✅ AUTO-CREATE: If order_settlement records don't exist, create them
    if (orderSettlements.length !== orderIds.length) {
      const existingIds = orderSettlements.map((os) => os.order.id);
      const missingIds = orderIds.filter((id) => !existingIds.includes(id));

      // console.log(`⚠️ [CREATE] Creating missing order_settlement records for orders: ${missingIds.join(', ')}`);

      // Create missing order_settlement records
      const missingOrders = orders.filter(o => missingIds.includes(o.id));
      const newOrderSettlements = missingOrders.map(order => {
        // Calculate net payout: Product Subtotal (tax-free) - Platform Commission - Commission GST (18%) - TCS (1%)
        const productSubtotal = parseFloat(order.sub_total?.toString() || '0');
        const platformCommission = parseFloat(((productSubtotal * commissionRate) / 100).toFixed(2));
        const commissionGst = parseFloat(((platformCommission * 18) / 100).toFixed(2));
        const tcs = parseFloat(((productSubtotal * 1) / 100).toFixed(2));
        const netPayout = parseFloat((productSubtotal - platformCommission - commissionGst - tcs).toFixed(2));
        
        const os = new OrderSettlement();
        os.order = order;
        os.settled_by = 'store';
        os.settled_status = 'pending';
        os.payment_type = order.payment_method || 'online';
        os.settled_by_type = 'STORE' as any;
        os.commission_amount = platformCommission;
        os.tax_amount = commissionGst;
        os.gross = parseFloat(order.total_amount?.toString() || '0');
        os.net_payout = netPayout;
        os.tcs_amount = tcs;
        return os;
      });

      const savedSettlements = await orderSettlementRepo.save(newOrderSettlements);
      orderSettlements.push(...savedSettlements);

      // console.log(`✅ [CREATE] Created ${newOrderSettlements.length} order_settlement record(s)`);
    }

    const orderMap = new Map(orders.map((o) => [o.id, o]));
    const orderSettlementMap = new Map(orderSettlements.map((os) => [os.order.id, os]));

    let totalGross = 0;
    let totalSettlement = 0;

    // First pass: Validate and fix any invalid order_settlement records
    for (const d of storeSettlementCreate.details) {
      const order = orderMap.get(d.orderId);
      const os = orderSettlementMap.get(d.orderId);

      if (!order || !os) {
        throw new NotFoundException(`Missing data for order ${d.orderId}`);
      }

      // Validation: If net_payout is missing/invalid for non-cancelled orders, recalculate and update
      if (order.status !== 'cancelled' && (!os.net_payout || Number(os.net_payout) === 0)) {
        // console.warn(`⚠️ [CREATE] Order ${order.id} has invalid/missing net_payout (${os.net_payout}), recalculating...`);
        const calculatedAmount = this.calculateSettlementAmount(order, commissionRate);
        
        // Update order_settlement record to fix the data
        const productSubtotal = parseFloat(order.sub_total?.toString() || '0');
        const platformCommission = parseFloat(((productSubtotal * commissionRate) / 100).toFixed(2));
        const commissionGst = parseFloat(((platformCommission * 18) / 100).toFixed(2));
        const tcs = parseFloat(((productSubtotal * 1) / 100).toFixed(2));
        os.net_payout = calculatedAmount;
        os.commission_amount = platformCommission;
        os.tax_amount = commissionGst;
        os.tcs_amount = tcs;
        await orderSettlementRepo.save(os);
        // console.log(`✅ [CREATE] Updated order_settlement.net_payout for order ${order.id} to ${calculatedAmount}`);
      }
    }

    // Second pass: Create settlement details using order_settlement.net_payout
    const details = storeSettlementCreate.details.map((d) => {
      const order = orderMap.get(d.orderId);
      const os = orderSettlementMap.get(d.orderId);

      if (!order || !os) {
        throw new NotFoundException(`Missing data for order ${d.orderId}`);
      }

      // ✅ Use order.total_gross_amount for gross amount (if available), otherwise fallback to total_amount - tip_amount
      const orderGrossAmount = Number(order.total_gross_amount) || 0;
      let grossAmountForOrder = 0;
      if (orderGrossAmount > 0) {
        grossAmountForOrder = orderGrossAmount;
      } else {
        const totalOrderAmount = Number(order.total_amount) || 0;
      const tipAmount = Number(order.tip_amount) || 0;
        grossAmountForOrder = Math.max(0, totalOrderAmount - tipAmount);
      }
      
      // ✅ Option 1: Use order_settlement.net_payout as source of truth (preserves historical accuracy)
      // This ensures consistency with what was calculated at order creation time
      const settleAmount = Number(os.net_payout || 0);
      
      // If order is cancelled, no amount should be added to settlement (gross and settlement both zero)
      if (order.status === 'cancelled') {
        // Don't add anything to totals for cancelled orders
        totalGross += 0;
        totalSettlement += 0;
      } else {
        // ✅ Gross amount = order.total_gross_amount (from order table)
        totalGross += grossAmountForOrder;
        totalSettlement += settleAmount;
      }

      return settlementDetailRepo.create({
        settlement: { id: 0 } as any, // assign later
        order: { id: order.id } as any,
        settle_amount: settleAmount,
      });
    });

    // Generate business invoice no (settlement_id): {ORG_CODE}-{YYYYMMDD}-{SEQ}
    // Use pessimistic locking when inside a transaction to prevent duplicate IDs
    const orgCode = (store.organization_code || 'DEFAULT').toUpperCase();
    const today = new Date();
    const dateStr = today.toISOString().split('T')[0].replace(/-/g, ''); // YYYYMMDD

    let existingSettlementsQueryBuilder;
    if (queryRunner) {
      // Pessimistic write lock: prevents concurrent transactions from reading the same count
      existingSettlementsQueryBuilder = queryRunner.manager
        .createQueryBuilder(StoreSettlement, 'ss')
        .setLock('pessimistic_write')
        .where('ss.settlement_id LIKE :pattern', { pattern: `${orgCode}-${dateStr}-%` });
    } else {
      existingSettlementsQueryBuilder = settlementRepo
        .createQueryBuilder('ss')
        .where('ss.settlement_id LIKE :pattern', { pattern: `${orgCode}-${dateStr}-%` });
    }
    const existingSettlements = await existingSettlementsQueryBuilder.getMany();
    const seq = existingSettlements.length + 1;
    const settlementId = `${orgCode}-${dateStr}-${String(seq).padStart(3, '0')}`;

    const settlement = settlementRepo.create({
      store,
      gross_amount: totalGross,
      settlement_amount: totalSettlement,
      settlement_type: storeSettlementCreate.settlement_type,
      settlement_id: settlementId,
      created_by: user?.id,
      updated_by: user?.id,
    });

    // Save returns single entity when passing single entity
    const savedSettlement = await settlementRepo.save(settlement);

    // Type guard: ensure we have a single entity, not an array
    if (Array.isArray(savedSettlement)) {
      throw new Error('Expected single settlement but got array');
    }

    details.forEach((detail) => (detail.settlement = { id: savedSettlement.id } as any));
    await settlementDetailRepo.save(details);

    savedSettlement.details = details;
    return savedSettlement;
  }

  async storeSettlementUpdate(id: number, dto: CreateStoreSettlementDto, user?: any) {
    const settlement = await this.storeSettlementRepository.findOne({
      where: { id },
      relations: ['details', 'store', 'store.config', 'store.bankDetail'],
    });

    if (!settlement) {
      throw new NotFoundException(`Settlement with id ${id} not found`);
    }

    // Get commission rate from store config, default to 8% if not set
    const commissionRate = Number(settlement.store.config?.order_commission_percentage ?? 8);

    const orderIds = dto.details?.map((d) => d.orderId) || [];

    if (!orderIds.length) {
      throw new BadRequestException('No order IDs provided in details');
    }

    // ✅ VALIDATION: Check if orders are already in other settlements
    const ordersInOtherSettlements = await this.storeSettlementDetailRepository
      .createQueryBuilder('detail')
      .innerJoin('detail.settlement', 's')
      .where('detail.orderId IN (:...orderIds)', { orderIds })
      .andWhere('s.id != :settlementId', { settlementId: id })
      .andWhere('s.settlement_status NOT IN (:...excludedStatuses)', {
        excludedStatuses: ['voided', 'failed']
      })
      .select(['detail.orderId', 's.id', 's.settlement_status'])
      .getRawMany();

    if (ordersInOtherSettlements.length > 0) {
      const conflictDetails = ordersInOtherSettlements.map(
        (o) => `Order ${o.detail_orderId} in Settlement #${o.s_id} (${o.s_settlement_status})`
      );
      throw new BadRequestException(
        `Orders already in other settlements: ${conflictDetails.join(', ')}`
      );
    }

    // ✅ VALIDATION: Check if orders are already settled in order_settlement (store settlements only)
    const alreadySettledOrders = await this.orderSettlementRepository.find({
      where: {
        order: { id: In(orderIds) },
        settled_status: 'settled',
        settled_by_type: SettledByType.STORE, // ✅ Only check store settlement records
      },
      relations: ['order'],
    });

    if (alreadySettledOrders.length > 0) {
      const settledOrderIds = alreadySettledOrders.map((os) => os.order.id);
      throw new BadRequestException(
        `Orders already settled: ${settledOrderIds.join(', ')}`
      );
    }

    await this.storeSettlementDetailRepository.delete({ settlement: { id } });

    const orders = await this.orderRepository.find({
      where: { id: In(orderIds) },
    });

    if (orders.length !== orderIds.length) {
      const foundIds = orders.map((o) => o.id);
      const missingIds = orderIds.filter((id) => !foundIds.includes(id));
      throw new NotFoundException(`Orders not found: ${missingIds.join(', ')}`);
    }

    // ✅ Get existing order_settlement records (store settlements only)
    const orderSettlements = await this.orderSettlementRepository.find({
      where: { 
        order: { id: In(orderIds) },
        settled_by_type: SettledByType.STORE, // ✅ Only get store settlement records
      },
      relations: ['order'],
    });

    // ✅ AUTO-CREATE: If order_settlement records don't exist, create them
    if (orderSettlements.length !== orderIds.length) {
      const existingIds = orderSettlements.map((os) => os.order.id);
      const missingIds = orderIds.filter((id) => !existingIds.includes(id));

      // console.log(`⚠️ Creating missing order_settlement records for orders: ${missingIds.join(', ')}`);

      // Create missing order_settlement records
      const missingOrders = orders.filter(o => missingIds.includes(o.id));
      const newOrderSettlements = missingOrders.map(order => {
        // Calculate net payout: Product Subtotal (tax-free) - Platform Commission - Commission GST (18%) - TCS (1%)
        const productSubtotal = parseFloat(order.sub_total?.toString() || '0');
        const platformCommission = parseFloat(((productSubtotal * commissionRate) / 100).toFixed(2));
        const commissionGst = parseFloat(((platformCommission * 18) / 100).toFixed(2));
        const tcs = parseFloat(((productSubtotal * 1) / 100).toFixed(2));
        const netPayout = parseFloat((productSubtotal - platformCommission - commissionGst - tcs).toFixed(2));
        
        const os = new OrderSettlement();
        os.order = order;
        os.settled_by = 'store';
        os.settled_status = 'pending';
        os.payment_type = order.payment_method || 'online';
        os.settled_by_type = 'STORE' as any;
        os.commission_amount = platformCommission;
        os.tax_amount = commissionGst;
        os.gross = parseFloat(order.total_amount?.toString() || '0');
        os.net_payout = netPayout;
        os.tcs_amount = tcs;
        return os;
      });

      const savedSettlements = await this.orderSettlementRepository.save(newOrderSettlements);
      orderSettlements.push(...savedSettlements);

      // console.log(`✅ Created ${newOrderSettlements.length} order_settlement record(s)`);
    }

    const orderMap = new Map(orders.map((o) => [o.id, o]));
    const orderSettlementMap = new Map(orderSettlements.map((os) => [os.order.id, os]));

    let totalGross = 0;
    let totalSettlement = 0;

    // First pass: Validate and fix any invalid order_settlement records
    for (const d of dto.details) {
      const order = orderMap.get(d.orderId);
      const os = orderSettlementMap.get(d.orderId);

      if (!order || !os) {
        throw new NotFoundException(`Missing data for order ${d.orderId}`);
      }

      // Validation: If net_payout is missing/invalid for non-cancelled orders, recalculate and update
      if (order.status !== 'cancelled' && (!os.net_payout || Number(os.net_payout) === 0)) {
        // console.warn(`⚠️ [UPDATE] Order ${order.id} has invalid/missing net_payout (${os.net_payout}), recalculating...`);
        const calculatedAmount = this.calculateSettlementAmount(order, commissionRate);
        
        // Update order_settlement record to fix the data
        const productSubtotal = parseFloat(order.sub_total?.toString() || '0');
        const platformCommission = parseFloat(((productSubtotal * commissionRate) / 100).toFixed(2));
        const commissionGst = parseFloat(((platformCommission * 18) / 100).toFixed(2));
        const tcs = parseFloat(((productSubtotal * 1) / 100).toFixed(2));
        os.net_payout = calculatedAmount;
        os.commission_amount = platformCommission;
        os.tax_amount = commissionGst;
        os.tcs_amount = tcs;
        await this.orderSettlementRepository.save(os);
        // console.log(`✅ [UPDATE] Updated order_settlement.net_payout for order ${order.id} to ${calculatedAmount}`);
      }
    }

    // Second pass: Create settlement details using order_settlement.net_payout
    const newDetails = dto.details.map((d) => {
      const order = orderMap.get(d.orderId);
      const os = orderSettlementMap.get(d.orderId);

      if (!order || !os) {
        throw new NotFoundException(`Missing data for order ${d.orderId}`);
      }

      // ✅ Use order.total_gross_amount for gross amount (if available), otherwise fallback to total_amount - tip_amount
      const orderGrossAmount = Number(order.total_gross_amount) || 0;
      let grossAmountForOrder = 0;
      if (orderGrossAmount > 0) {
        grossAmountForOrder = orderGrossAmount;
      } else {
        const totalOrderAmount = Number(order.total_amount) || 0;
      const tipAmount = Number(order.tip_amount) || 0;
        grossAmountForOrder = Math.max(0, totalOrderAmount - tipAmount);
      }
      
      // ✅ Option 1: Use order_settlement.net_payout as source of truth (preserves historical accuracy)
      // This ensures consistency with what was calculated at order creation time
      const settleAmount = Number(os.net_payout || 0);
      
      // If order is cancelled, no amount should be added to settlement (gross and settlement both zero)
      if (order.status === 'cancelled') {
        // Don't add anything to totals for cancelled orders
        totalGross += 0;
        totalSettlement += 0;
      } else {
        // ✅ Gross amount = order.total_gross_amount (from order table)
        totalGross += grossAmountForOrder;
        totalSettlement += settleAmount;
      }

      return this.storeSettlementDetailRepository.create({
        settlement: { id } as any,
        order: { id: order.id } as any,
        settle_amount: settleAmount,
      });
    });

    await this.storeSettlementDetailRepository.save(newDetails);

    settlement.gross_amount = totalGross;
    settlement.settlement_amount = totalSettlement;
    settlement.settlement_type = dto.settlement_type ?? settlement.settlement_type;
    settlement.updated_by = user?.id;
    settlement.details = newDetails;

    const updatedSettlement = await this.storeSettlementRepository.save(settlement);

    return updatedSettlement;
  }

  /**
   * Create automatic settlements for all stores
   * Processes all eligible orders up to current time (not date-based)
   * Uses batch processing to split large order sets into multiple settlements
   */
  async createAutomaticSettlementsForAllStores(user?: any) {
    const logger = new Logger('AutomaticSettlements');
    logger.log('🚀 Starting automatic settlements for all stores...');

    // ✅ Get all stores with organization_code = 'tazty' (case-insensitive)
    const stores = await this.storeRepository
      .createQueryBuilder('store')
      .andWhere('LOWER(store.organization_code) = :orgCode', { orgCode: 'tazty' })
      .leftJoinAndSelect('store.config', 'config')
      .getMany();

    logger.log(`📦 Found ${stores.length} stores with organization_code 'tazty'`);

    const results = {
      totalStores: stores.length,
      processed: 0,
      skipped: 0,
      failed: 0,
      settlementsCreated: 0,
      details: [] as Array<{ storeId: number; storeName?: string; settlementId?: number; orderCount?: number; error?: string }>,
    };

    // Get batch size from config (default: 100 orders per settlement)
    const batchSize = Number(process.env.SETTLEMENT_BATCH_SIZE || 100);

    for (const store of stores) {
      try {
        // Get eligible orders for this store (all eligible orders, not date-filtered)
        const eligibleOrders = await this.getEligibleOrdersForSettlement(store.id);
        if (!eligibleOrders.data?.settlements || eligibleOrders.data.settlements.length === 0) {
          logger.log(`⏭️  Store ${store.id} (${store.name}): No eligible orders`);
          results.skipped++;
          continue;
        }

        const ordersToSettle = eligibleOrders.data.settlements;
        logger.log(`📋 Store ${store.id} (${store.name}): Found ${ordersToSettle.length} eligible orders`);

        // Split orders into batches
        const orderBatches: any[][] = [];
        for (let i = 0; i < ordersToSettle.length; i += batchSize) {
          orderBatches.push(ordersToSettle.slice(i, i + batchSize));
        }

        logger.log(`📦 Store ${store.id}: Split into ${orderBatches.length} batch(es)`);

        // Use transaction with pessimistic locking to prevent race conditions
        const queryRunner = this.dataSource.createQueryRunner();
        await queryRunner.connect();
        await queryRunner.startTransaction();

        try {
          // Note: No need to check for existing draft settlements here.
          // The getEligibleOrdersForSettlement method already filters out orders
          // that are part of any existing settlement (including drafts).
          // If eligible orders are returned, they should be settled even if a draft exists.

          // Create one settlement per batch
          for (const batch of orderBatches) {
            const createDto: CreateStoreSettlementDto = {
              storeId: store.id,
              settlement_type: 'automatic',
              details: batch.map((order: any) => ({ orderId: order.order_id || order.settlement_id })),
            };

            const settlement = await this.storeSettlementCreate(createDto, user, queryRunner);
            if (settlement?.id) {
              results.settlementsCreated++;
              results.details.push({
                storeId: store.id,
                storeName: store.name,
                settlementId: settlement.id,
                orderCount: batch.length,
              });
              logger.log(`✅ Store ${store.id}: Created settlement ${settlement.id} with ${batch.length} orders`);
            }
          }

          await queryRunner.commitTransaction();
          results.processed++;
        } catch (error) {
          await queryRunner.rollbackTransaction();
          throw error;
        } finally {
          await queryRunner.release();
        }
      } catch (error) {
        logger.error(`❌ Store ${store.id} (${store.name}): Error - ${error.message}`, error.stack);
        results.failed++;
        results.details.push({
          storeId: store.id,
          storeName: store.name,
          error: error.message,
        });
      }
    }

    logger.log(`✅ Automatic settlements complete: ${results.settlementsCreated} settlements created, ${results.processed} stores processed, ${results.skipped} skipped, ${results.failed} failed`);

    return new ResponseDto(
      true,
      'Automatic settlements processed successfully',
      200,
      results,
    );
  }

  async updateSettlementStatus(id: number, dto: UpdateSettlementStatusDto, user?: any) {
    const settlement = await this.storeSettlementRepository.findOne({
      where: { id },
    });

    if (!settlement) {
      throw new NotFoundException(`Settlement with id ${id} not found`);
    }

    const validTransitions: Record<string, string[]> = {
      draft: ['invoiced', 'voided'],
      invoiced: ['disbursement_in_progress', 'settled', 'failed'], // ✅ Added 'settled'
      disbursement_in_progress: ['partially_settled', 'settled', 'failed'],
      partially_settled: ['settled', 'failed'],
      failed: ['disbursement_in_progress', 'voided'],
    };

    const current = settlement.settlement_status.toLowerCase();
    const next = dto.status.toLowerCase();

    if (current === next) {
      throw new BadRequestException(`Settlement is already in status '${next}'`);
    }

    // Validate allowed transition (optional, but recommended)
    if (
      validTransitions[current] &&
      !validTransitions[current].includes(next)
    ) {
      throw new BadRequestException(
        `Cannot transition from '${current}' to '${next}'`,
      );
    }

    settlement.settlement_status = dto.status;
    settlement.updated_by = user?.id;

    // Save payment details when marking as settled
    // Bank details are accessed via store.bankDetail relationship
    if (dto.status.toLowerCase() === 'settled') {
      if (dto.settlement_reference_id) settlement.settlement_reference_id = dto.settlement_reference_id;
      if (dto.payment_mode) settlement.payment_mode = dto.payment_mode;
      settlement.settled_at = new Date();
    }

    await this.storeSettlementRepository.save(settlement);

    // Get all order IDs in this settlement (needed for both settled and voided)
    const settlementWithDetails = await this.storeSettlementRepository.findOne({
      where: { id },
      relations: ['details', 'details.order'],
    });

    // ✅ NEW: When marking as SETTLED, update order_settlement records
    if (dto.status.toLowerCase() === 'settled') {
      if (settlementWithDetails?.details && settlementWithDetails.details.length > 0) {
        const orderIds = settlementWithDetails.details.map(d => d.order.id);
        // console.log(`🔍 [SETTLED] Updating order_settlement for order IDs:`, orderIds);

        // ✅ CRITICAL: Filter by settled_by_type: 'store' to update the correct order_settlement records
        // An order can have multiple order_settlement records (one for logistics, one for store)
        // We need to update only the STORE settlement records
        const existingRecords = await this.orderSettlementRepository.find({
          where: { 
            order: { id: In(orderIds) },
            settled_by_type: SettledByType.STORE, // ✅ Only get store settlement records
          },
          relations: ['order'],
        });

        // console.log(`📊 Found ${existingRecords.length} order_settlement records:`,
        //   existingRecords.map(r => ({
        //     id: r.id,
        //     orderId: r.order.id,
        //     settled_by: r.settled_by,
        //     current_status: r.settled_status
        //   }))
        // );

        if (existingRecords.length === 0) {
          // console.warn(`⚠️ No order_settlement records found for these orders. They need to be created first.`);
        } else {
          // Update order_settlement status to 'settled'
          // Update records where settled_by_type = 'STORE' (store settlement records)
          const updateResult = await this.orderSettlementRepository
            .createQueryBuilder()
            .update()
            .set({
              settled_status: 'settled',
              updated_at: new Date()
            })
            .where('orderId IN (:...orderIds)', { orderIds })
            .andWhere('settled_by_type = :settledByType', { settledByType: 'store' })
            .execute();

          // console.log(`✅ Updated ${updateResult.affected} order_settlement record(s) to 'settled' for store settlements`);
        }
      }

      // Generate PDF invoice and Excel report, then send email notification
      try {
        // Fetch full settlement with all relations needed for email
        const fullSettlement = await this.storeSettlementRepository.findOne({
          where: { id },
          relations: ['store', 'store.bankDetail', 'store.config', 'store.address', 'details', 'details.order'],
        });

        if (fullSettlement) {
          // Generate PDF invoice
          const pdfPath = await this.generateInvoiceForSettlement(fullSettlement);

          // Generate Excel report
          const excelPath = await this.generateSettlementExcelReportInternal(fullSettlement);

          // Prepare email details
          const store = fullSettlement.store;
          const orderCount = fullSettlement.details?.length || 0;
          const settlementDate = fullSettlement.settled_at
            ? new Date(fullSettlement.settled_at).toLocaleDateString('en-GB', {
                day: '2-digit',
                month: 'short',
                year: 'numeric',
              })
            : new Date().toLocaleDateString('en-GB', {
                day: '2-digit',
                month: 'short',
                year: 'numeric',
              });

          const recipientEmail = store.address?.email || store.owner_email || 'support@valardigital.in';
          
          // ✅ Calculate Product Value from order.subtotal
          let calculatedProductValue = 0;
          const isDraft = (fullSettlement.settlement_status || '').toLowerCase() === 'draft';
          
          if (fullSettlement.details && fullSettlement.details.length > 0) {
            fullSettlement.details.forEach((detail: any) => {
              const order = detail.order;
              if (!order) return;

              // For draft settlements, include cancelled orders' subtotal
              // For non-draft settlements, exclude cancelled orders
              if (!isDraft && order.status === 'cancelled') {
                return;
              }

              // Use order.sub_total for Product Value
              const orderSubtotal = parseFloat(order.sub_total?.toString() || '0') || 0;
              calculatedProductValue += orderSubtotal;
            });
          } else {
            // Fallback: calculate from stored gross_amount if details are not available
            // This is a fallback, ideally we should have details
            calculatedProductValue = parseFloat(fullSettlement.gross_amount?.toString() || '0') || 0;
          }

          const settlementDetails = {
            orgCode: store.organization_code || 'valar',
            storeName: store.name || store.display_name || 'Store',
            settlementId: fullSettlement.settlement_id || fullSettlement.id.toString(), // Business invoice no (TAZTY-… / numeric id)
            settlementReferenceId: fullSettlement.settlement_reference_id || '', // Bank/UTR only; optional in email
            settlementDate,
            paymentMode: fullSettlement.payment_mode || 'NEFT',
            orderCount,
            grossAmount: calculatedProductValue.toFixed(2), // Product Value (will be renamed in template)
            settlementAmount: parseFloat(fullSettlement.settlement_amount?.toString() || '0').toFixed(2),
          };

          // Send email with attachments (PDF only, no Excel)
          const attachments: Array<{ filename: string; path: string }> = [];
          if (pdfPath) {
            attachments.push({
              filename: `settlement-invoice-${fullSettlement.id}.pdf`,
              path: pdfPath,
            });
          }
          await this.mailService.settlementNotification(
            recipientEmail,
            settlementDetails,
            attachments,
          );

          // console.log(`✅ Settlement notification email sent to ${recipientEmail}`);
        }
      } catch (error) {
        // console.error(`❌ Failed to send settlement notification email:`, error);
        // Don't throw error - settlement status update should succeed even if email fails
      }
    }

    // ✅ NEW: When marking as VOIDED, release orders and reset order_settlement
    if (dto.status.toLowerCase() === 'voided') {
      if (settlementWithDetails?.details && settlementWithDetails.details.length > 0) {
        const orderIds = settlementWithDetails.details.map(d => d.order.id);
        // console.log(`🔍 [VOIDED] Releasing orders and resetting status for IDs:`, orderIds);

        // Delete store_settlement_detail records to release orders
        await this.storeSettlementDetailRepository
          .createQueryBuilder()
          .delete()
          .where('settlementId = :settlementId', { settlementId: id })
          .execute();

        // console.log(`🗑️ Deleted store_settlement_detail records for settlement ${id}`);

        // Reset order_settlement back to 'pending' so orders become eligible again
        const resetResult = await this.orderSettlementRepository
          .createQueryBuilder()
          .update()
          .set({
            settled_status: 'pending',
            updated_at: new Date()
          })
          .where('orderId IN (:...orderIds)', { orderIds })
          .andWhere('settled_by = :settledBy', { settledBy: 'store' })
          .execute();

        // console.log(`✅ Reset ${resetResult.affected} order_settlement record(s) to 'pending'`);
        // console.log(`✅ Orders are now eligible for new settlements`);
      }
    }

    return {
      message: `Settlement #${id} status updated to '${dto.status}'`,
      settlement,
    };
  }

  async generateSettlementInvoice(id: number) {
    const settlement = await this.storeSettlementRepository.findOne({
      where: { id: id },
      relations: ['store', 'store.bankDetail', 'store.address', 'store.config', 'details', 'details.order'],
    });

    if (!settlement) throw new NotFoundException(`Settlement with id ${id} not found`);

    // Allow invoice generation for draft, invoiced and post-invoiced statuses
    const allowedStatuses = ['draft', 'invoiced', 'disbursement_in_progress', 'partially_settled', 'settled'];
    if (!allowedStatuses.includes(settlement.settlement_status))
      throw new NotFoundException(`Settlement ${id} cannot generate invoice because status is '${settlement.settlement_status}'`);

    // Note: For PDF generation (viewing/downloading), we don't validate order conflicts
    // These validations are only needed when creating/updating settlements, not for viewing documents

    const pdfPath = await this.generateInvoiceForSettlement(settlement);

    return pdfPath;
  }

  /**
   * Safely convert TypeORM decimal/string/number to number for formatting
   */
  private toNumber(value: any): number {
    if (value == null) return 0;
    if (typeof value === 'number') return value;
    if (typeof value === 'string') return parseFloat(value) || 0;
    // Handle TypeORM Decimal type or other objects
    const num = Number(value);
    return isNaN(num) ? 0 : num;
  }

  private async generateInvoiceForSettlement(settlement: StoreSettlement) {
    const invoiceDate = new Date().toLocaleDateString();

    // Always fetch store with all necessary relations to ensure data is available
    const storeId = settlement.store?.id;
    if (!storeId) {
      throw new NotFoundException(`Store ID not found for settlement ID ${settlement.id}`);
    }

    // Use query builder to ensure all relations are loaded
    const store = await this.storeRepository
      .createQueryBuilder('store')
      .leftJoinAndSelect('store.address', 'address')
      .leftJoinAndSelect('store.kycDocument', 'kycDocument')
      .leftJoinAndSelect('store.config', 'config')
      .leftJoinAndSelect('store.bankDetail', 'bankDetail')
      .where('store.id = :storeId', { storeId })
      .getOne();

    if (!store) {
      throw new NotFoundException(`Store not found for settlement ID ${settlement.id}`);
    }

    // Debug logging - comprehensive check (disabled in production)
    // console.log('📄 Invoice Generation - Store Data:', {
    //   storeId: store.id,
    //   hasAddress: !!store.address,
    //   addressPhone: store.address?.phone_number,
    //   ownerPhone: store.owner_phone_number,
    //   hasBankDetail: !!store.bankDetail,
    //   bankDetailPan: store.bankDetail?.pan_number,
    //   hasKycDocument: !!store.kycDocument,
    //   kycPanCard: store.kycDocument?.pan_card,
    //   kycOwnerPanCard: store.kycDocument?.owner_pan_card,
    // });

    // Get commission rate from store config, default to 8% if not set
    const commissionRate = Number(store.config?.order_commission_percentage ?? 8);

    const orderIds = settlement.details.map((d) => d.order.id);
    
    // ✅ Fetch orders directly to ensure we have complete and accurate data
    const fetchedOrders = await this.orderRepository.find({
      where: { id: In(orderIds) },
    });
    const orderMap = new Map(fetchedOrders.map((o) => [o.id, o]));
    
    // ✅ CRITICAL: Filter by settled_by_type: 'store' to get the correct order_settlement record
    // An order can have multiple order_settlement records (one for logistics, one for store)
    // We need the STORE settlement record for invoice generation
    const orderSettlements = await this.orderSettlementRepository.find({
      where: { 
        order: { id: In(orderIds) },
        settled_by_type: SettledByType.STORE, // ✅ Only get store settlement records
      },
      relations: ['order'],
    });

    // Calculate total delivery charges and tip amounts across all orders (excluding cancelled)
    let totalDeliveryCharges = 0;
    let totalTipAmount = 0;
    settlement.details.forEach((d) => {
      const order = d.order;
      // Exclude cancelled orders from delivery charges and tip amount calculations
      if (!order || order.status === 'cancelled') {
        return;
      }
      const deliveryCharges = parseFloat(order.shipping_charge?.toString() || '0');
      const tipAmount = parseFloat(order.tip_amount?.toString() || '0');
      totalDeliveryCharges += deliveryCharges;
      totalTipAmount += tipAmount;
    });

    // Use the actual settlement totals from database
    // gross_amount in DB already excludes tip amount (after our update)
    // But for invoice, we need to calculate from order totals (excluding cancelled orders)
    const totalGrossWithDeliveryAndTip = settlement.details.reduce((sum, d) => {
      const order = d.order;
      // Exclude cancelled orders from gross amount calculation
      if (!order || order.status === 'cancelled') {
        return sum;
      }
      return sum + parseFloat(order.total_amount?.toString() || '0');
    }, 0);
    const totalNetPayout = parseFloat(settlement.settlement_amount?.toString() || '0');
    
    // Product value (gross excluding delivery and tip) - this is what deductions are calculated on
    // Exclude cancelled orders from calculations
    const totalGross = totalGrossWithDeliveryAndTip - totalDeliveryCharges - totalTipAmount;
    
    // Calculate breakdown for each order for display in table
    // ✅ Use order_settlement as authoritative source for all values
    const orders = settlement.details.map((d) => {
      // ✅ Use order from orderMap (directly fetched) instead of d.order (might be incomplete)
      const order = orderMap.get(d.order.id) || d.order;
      const orderId = order?.id || d.order.id;
      // ✅ CRITICAL: Find order_settlement with settled_by_type: 'store' (already filtered above)
      // Use the fetched order's ID to ensure we get the correct order_settlement
      const os = orderSettlements.find((o) => o.order.id === orderId && o.settled_by_type === SettledByType.STORE);
      
      if (!order) {
        const commissionAmount = this.toNumber(os?.commission_amount || 0);
        const taxAmount = this.toNumber(os?.tax_amount || 0);
        const tcsAmount = this.toNumber(os?.tcs_amount || 0);
        const charges = taxAmount + tcsAmount; // For backward compatibility
        const netPayout = this.toNumber(os?.net_payout || 0);
        const productSubtotal = 0;
        // ✅ Platform Commission is directly available from commission_amount
        const platformCommission = commissionAmount;
        return {
          orderId: d.order.id,
          status: 'unknown',
          grossAmount: '0.00', // Gross Amount
          productValue: '0.00', // Product Value
          charges: charges.toFixed(2), // ✅ Charges (Commission GST + TCS combined)
          netPayout: netPayout.toFixed(2), // ✅ Use order_settlement.net_payout directly
          settledBy: os?.settled_by ?? '-',
          paymentType: os?.payment_type ?? '-',
          // raw values for accurate aggregation
          rawPlatformCommission: platformCommission,
          rawCharges: charges,
          rawTaxAmount: taxAmount,
          rawTcsAmount: tcsAmount,
        };
      }

      // If order is cancelled, include it with a clear status label but exclude it from totals
      if (order.status === 'cancelled') {
        // Derive display values from order / order_settlement if available
        const productSubtotal = parseFloat(order.sub_total?.toString() || '0') || 0;
        const osForCancelled = os;

        let platformCommission = 0;
        let commissionGst = 0;
        let tcsAmount = 0;
        let netPayout = 0;

        if (osForCancelled) {
          platformCommission = parseFloat(osForCancelled.commission_amount?.toString() || '0') || 0;
          commissionGst = parseFloat(osForCancelled.tax_amount?.toString() || '0') || 0;
          tcsAmount = parseFloat(osForCancelled.tcs_amount?.toString() || '0') || 0;
          netPayout = parseFloat(osForCancelled.net_payout?.toString() || '0') || 0;
        } else {
          // Fallback: use commission rate from store config for display only
          platformCommission = (productSubtotal * commissionRate) / 100;
          commissionGst = (platformCommission * 18) / 100;
          tcsAmount = (productSubtotal * 1) / 100;
          const totalDeductions = platformCommission + commissionGst + tcsAmount;
          netPayout = productSubtotal - totalDeductions;
        }

        const chargesDisplay = commissionGst + tcsAmount;

        // Gross amount for display (total_amount - tip), but this is only informational
        const orderGrossAmount = parseFloat(order.total_gross_amount?.toString() || '0') || 0;
        let grossAmountDisplay = 0;
        if (orderGrossAmount > 0) {
          grossAmountDisplay = orderGrossAmount;
        } else {
          const totalOrderAmount = parseFloat(order.total_amount?.toString() || '0') || 0;
          const tipAmount = parseFloat(order.tip_amount?.toString() || '0') || 0;
          grossAmountDisplay = Math.max(0, totalOrderAmount - tipAmount);
        }

        const roundedGrossAmount = Math.round(grossAmountDisplay * 100) / 100;
        const roundedProductValue = Math.round(productSubtotal * 100) / 100;
        const roundedCharges = Math.round(chargesDisplay * 100) / 100;
        const roundedNet = Math.round(netPayout * 100) / 100;

        return {
          orderId: orderId, // ✅ Use the fetched order's ID
          status: 'cancelled',
          grossAmount: roundedGrossAmount.toFixed(2),
          productValue: roundedProductValue.toFixed(2),
          charges: roundedCharges.toFixed(2),
          netPayout: roundedNet.toFixed(2),
          settledBy: os?.settled_by ?? '-',
          paymentType: os?.payment_type ?? '-',
          // raw values for accurate aggregation - keep zero so totals exclude cancelled
          rawPlatformCommission: 0,
          rawCharges: 0,
          rawTaxAmount: 0,
          rawTcsAmount: 0,
        };
      }

      // ✅ Use order_settlement as authoritative source if available
      if (os && os.net_payout !== null && os.net_payout !== undefined) {
        // Product subtotal (tax-free product value) - base for commission calculation
        const productSubtotal = parseFloat(order.sub_total?.toString() || '0') || 0;
        // Product GST (CGST + SGST) - stored separately (not used for Product Value display)
        const productGst = parseFloat(order.tax_amount?.toString() || '0') || 0;
        
        // ✅ Use authoritative values from order_settlement
        // For STORE settlement: commission_amount = platformCommission, tax_amount = commissionGst
        const commissionAmount = parseFloat(os.commission_amount?.toString() || '0');
        const taxAmount = parseFloat(os.tax_amount?.toString() || '0');
        const tcsAmount = parseFloat(os.tcs_amount?.toString() || '0');
        // charges = tax_amount + tcs_amount (for backward compatibility in PDF)
        const charges = taxAmount + tcsAmount;
        
        // ✅ Platform Commission is directly available from commission_amount
        const platformCommission = commissionAmount;
        const netPayout = parseFloat(os.net_payout?.toString() || '0');
        
        // ✅ Gross Amount = order.total_gross_amount (if available), otherwise total_amount - tip_amount
        const orderGrossAmount = parseFloat(order.total_gross_amount?.toString() || '0') || 0;
        let grossAmount = 0;
        if (orderGrossAmount > 0) {
          grossAmount = orderGrossAmount;
        } else {
          const totalOrderAmount = parseFloat(order.total_amount?.toString() || '0') || 0;
          const tipAmount = parseFloat(order.tip_amount?.toString() || '0') || 0;
          grossAmount = Math.max(0, totalOrderAmount - tipAmount);
        }
        
        // ✅ Product Value = sub_total only (not sub_total + tax_amount)
        const productValueForInvoice = Math.max(0, productSubtotal); // Product Value = sub_total
        
        // console.log(`📄 Invoice Order ${orderId}:`, {
        //   orderGrossAmount: orderGrossAmount > 0 ? orderGrossAmount : 'calculated',
        //   grossAmount,
        //   productSubtotal,
        //   productGst,
        //   productValue: productValueForInvoice,
        //   commissionAmount,
        //   taxAmount,
        //   tcsAmount,
        //   platformCommission,
        //   netPayout,
        // });

        // Round values to 2 decimal places for display
        // ✅ Gross Amount from order table: total_amount - tip_amount
        const roundedGrossAmount = Math.round(grossAmount * 100) / 100;
        // ✅ Product Value = sub_total only
        const roundedProductValue = Math.round(productValueForInvoice * 100) / 100;
        // ✅ Charges from order_settlement (TCS + Commission GST combined)
        const roundedCharges = Math.round(charges * 100) / 100;
        // ✅ Net Payout from order_settlement.net_payout (authoritative source)
        const roundedNet = Math.round(netPayout * 100) / 100;
        // ✅ Platform Commission = net_payout + charges - subtotal
        const roundedPlatformCommission = Math.round(platformCommission * 100) / 100;

        return {
          orderId: orderId, // ✅ Use the fetched order's ID from order table
          status: order.status || 'unknown',
          grossAmount: roundedGrossAmount.toFixed(2), // ✅ Gross Amount: total_amount - tip_amount
          productValue: roundedProductValue.toFixed(2), // ✅ Product Value: sub_total
          charges: roundedCharges.toFixed(2), // ✅ From order_settlement.charges (TCS + Commission GST combined)
          netPayout: roundedNet.toFixed(2), // ✅ From order_settlement.net_payout
          settledBy: os?.settled_by ?? '-',
          paymentType: os?.payment_type ?? '-',
          // raw values for accurate aggregation
          rawPlatformCommission: roundedPlatformCommission, // ✅ Platform Commission
          rawCharges: charges, // ✅ Charges (TCS + Commission GST combined)
          rawTaxAmount: taxAmount, // ✅ Commission GST (tax_amount)
          rawTcsAmount: tcsAmount, // ✅ TCS (tcs_amount)
        };
      }

      // Fallback: Calculate breakdown if order_settlement doesn't exist
      // ✅ Use values directly from order table
      // Product subtotal (tax-free product value) - base for commission calculation
      const productSubtotal = parseFloat(order.sub_total?.toString() || '0') || 0;
      // Product GST (CGST + SGST) - stored separately (not used for Product Value display)
      const productGst = parseFloat(order.tax_amount?.toString() || '0') || 0;
      
      // ✅ Gross Amount = order.total_gross_amount (if available), otherwise total_amount - tip_amount
      const orderGrossAmount = parseFloat(order.total_gross_amount?.toString() || '0') || 0;
      let grossAmount = 0;
      if (orderGrossAmount > 0) {
        grossAmount = orderGrossAmount;
      } else {
        const totalOrderAmount = parseFloat(order.total_amount?.toString() || '0') || 0;
        const tipAmount = parseFloat(order.tip_amount?.toString() || '0') || 0;
        grossAmount = Math.max(0, totalOrderAmount - tipAmount);
      }
      
      // ✅ Calculate Platform Commission using commission rate from store config (defaults to 8%)
      const platformCommission = (productSubtotal * commissionRate) / 100; // Commission rate from store config
      const commissionGst = (platformCommission * 18) / 100; // Commission GST = Platform Commission * 18%
      const tcs = (productSubtotal * 1) / 100;
      
      // ✅ Charges = Commission GST + TCS (combined)
      const charges = commissionGst + tcs;
      const totalDeductions = platformCommission + charges;
      // ✅ Match Settlement Summary: Net Payout = Product Value (sub_total) - Platform Commission - Charges
      const netPayout = productSubtotal - totalDeductions;

      // ✅ Product Value = sub_total only (not sub_total + tax_amount)
      const productValue = productSubtotal;

      // Round values to 2 decimal places for display
      const roundedGrossAmount = Math.round(grossAmount * 100) / 100; // ✅ Gross Amount: total_amount - tip_amount
      const roundedProductValue = Math.round(productValue * 100) / 100; // ✅ Product Value = sub_total only
      const roundedCharges = Math.round(charges * 100) / 100; // ✅ Charges (Commission GST + TCS combined)
      const roundedNet = Math.round(netPayout * 100) / 100;
      // ✅ Platform Commission = net_payout + charges - subtotal
      const calculatedPlatformCommission = netPayout + charges - productSubtotal;
      const roundedPlatformCommission = Math.round(calculatedPlatformCommission * 100) / 100;

      return {
        orderId: orderId, // ✅ Use the fetched order's ID
        status: order.status || 'unknown',
        grossAmount: roundedGrossAmount.toFixed(2), // ✅ Gross Amount: total_amount - tip_amount
        productValue: roundedProductValue.toFixed(2), // ✅ Product Value: sub_total
        charges: roundedCharges.toFixed(2), // ✅ Charges (Commission GST + TCS combined)
        netPayout: roundedNet.toFixed(2), // ✅ Calculated net payout (fallback when order_settlement not available)
        settledBy: os?.settled_by ?? '-',
        paymentType: os?.payment_type ?? '-',
        // raw values for accurate aggregation
        rawPlatformCommission: roundedPlatformCommission, // ✅ Platform Commission
        rawCharges: charges, // ✅ Charges (Commission GST + TCS combined)
        rawTaxAmount: commissionGst, // ✅ Commission GST
        rawTcsAmount: tcs, // ✅ TCS
      };
    });

    // ✅ Calculate totals directly from the 'orders' array used in the table
    // This ensures totals match exactly what's displayed in the invoice table
    let totalPlatformCommissionFromOrders = 0;
    let totalChargesFromOrders = 0;
    let totalTaxAmountFromOrders = 0;
    let totalTcsAmountFromOrders = 0;
    let totalNetPayoutFromOrders = 0;

    let totalGrossAmountFromOrders = 0;
    let totalProductValueFromOrders = 0;

    orders.forEach((o) => {
      // Only count non-cancelled orders for totals (cancelled orders are informational only)
      if (o.status === 'cancelled') {
        return;
      }
      const productValue = parseFloat(o.productValue || '0');
      if (productValue > 0) {
        totalGrossAmountFromOrders += parseFloat(o.grossAmount || '0'); // ✅ Gross Amount
        totalProductValueFromOrders += productValue; // ✅ Product Value
        totalNetPayoutFromOrders += parseFloat(o.netPayout || '0');
        totalPlatformCommissionFromOrders += Number(o.rawPlatformCommission || 0); // ✅ Platform Commission
        totalChargesFromOrders += Number(o.rawCharges || 0); // ✅ Charges (TCS + Commission GST combined)
        totalTaxAmountFromOrders += Number(o.rawTaxAmount || 0); // ✅ Commission GST (tax_amount)
        totalTcsAmountFromOrders += Number(o.rawTcsAmount || 0); // ✅ TCS (tcs_amount)
      }
    });

    // Round to 2 decimal places
    const roundedPlatformCommission = Math.round(totalPlatformCommissionFromOrders * 100) / 100;
    const roundedCharges = Math.round(totalChargesFromOrders * 100) / 100;
    const roundedTaxAmount = Math.round(totalTaxAmountFromOrders * 100) / 100;
    const roundedTcsAmount = Math.round(totalTcsAmountFromOrders * 100) / 100;
    const roundedGrossAmountFromOrders = Math.round(totalGrossAmountFromOrders * 100) / 100;
    const roundedProductValueFromOrders = Math.round(totalProductValueFromOrders * 100) / 100;
    const roundedNetPayoutFromOrders = Math.round(totalNetPayoutFromOrders * 100) / 100;

    // ✅ Use totals from orders array (matches what's shown in table)
    const finalTotalGrossAmount = roundedGrossAmountFromOrders; // ✅ Gross Amount
    const finalTotalProductValue = roundedProductValueFromOrders; // ✅ Product Value
    const finalTotalNetPayout = roundedNetPayoutFromOrders;

    const address = store.address;
    const kyc = store.kycDocument;
    const bankDetail = store.bankDetail;

    // Get phone number from store.owner_phone_number (primary source)
    let phoneNumber = '-';
    if (store.owner_phone_number) {
      const ownerPhone = String(store.owner_phone_number).trim();
      // Only use if it's a valid phone number (not a URL, not empty, looks like a phone number)
      if (ownerPhone && !ownerPhone.startsWith('http') && !ownerPhone.includes('/') && ownerPhone.length >= 10) {
        phoneNumber = ownerPhone;
      }
    }
    
    // Get PAN number from store_bank_details.pan_number (primary source)
    // CRITICAL: Do NOT use kycDocument.pan_card or kycDocument.owner_pan_card (those are URLs)
    // Only use bankDetail.pan_number which should contain the actual PAN number
    let panNumber = '-';
    if (bankDetail?.pan_number) {
      const pan = String(bankDetail.pan_number).trim();
      // Validate: PAN should be alphanumeric, 10 characters, and NOT a URL/path
      // Check if it's a URL/path first (reject immediately)
      const isUrl = pan.startsWith('http') || 
                    pan.includes('/') || 
                    pan.includes('\\') || 
                    pan.includes('.jpeg') || 
                    pan.includes('.jpg') || 
                    pan.includes('.png') ||
                    pan.includes('linodeobjects.com') ||
                    pan.includes('sqc-bucket');
      
      if (!isUrl && pan.length === 10) {
        // PAN format: 5 letters + 4 digits + 1 letter (case-insensitive)
        const panRegex = /^[A-Za-z]{5}[0-9]{4}[A-Za-z]{1}$/;
        if (panRegex.test(pan)) {
          panNumber = pan.toUpperCase();
        } else {
          // console.warn(`⚠️ PAN format invalid: "${pan}" - should be 5 letters + 4 digits + 1 letter`);
        }
      } else if (isUrl) {
        // console.warn(`⚠️ PAN appears to be a URL/path: "${pan.substring(0, 50)}..." - rejecting`);
      } else {
        // console.warn(`⚠️ PAN length invalid: "${pan}" - should be 10 characters, got ${pan.length}`);
      }
    } else {
      // console.warn('⚠️ bankDetail.pan_number is missing or null');
    }
    
    // If bankDetail pan_number is not valid, do NOT fallback to kycDocument fields (they are URLs)
    if (panNumber === '-') {
      // console.error('❌ PAN number not found or invalid in bankDetail.pan_number. kycDocument fields contain URLs and should NOT be used.');
    }

    // console.log('📄 Invoice Data - Contact Info:', {
    //   phoneNumber,
    //   panNumber,
    //   email: address?.email,
    //   ownerPhone: store.owner_phone_number,
    //   hasBankDetail: !!bankDetail,
    //   bankDetailPan: bankDetail?.pan_number,
    //   kycPanCard: kyc?.pan_card,
    //   kycOwnerPanCard: kyc?.owner_pan_card,
    // });

    const invoiceData: any = {
      invoiceDate,
      entity_name: store.name,
      trade_name: store.display_name,
      merchant_id: store.organization_code,
      restaurant_id: store.id,
      gstin: store.gst_no ?? '-',
      pan: panNumber, // Use PAN number from bankDetail, not document path
      cin: store.udhayam_id ?? '-',
      email: address?.email ?? '-',
      phone_number: phoneNumber, // Add phone number from address or owner
      address: `${address?.address1 ?? ''}, ${address?.address2 ?? ''}, ${address?.city ?? ''} - ${address?.pincode ?? ''}`,
      state: address?.state ?? '-',
      state_code: this.getStateCode(address?.state),
      place_of_supply: address?.state ?? '-',
      storeLogo: store.logo ?? '',
      storeName: store.name,
      storeId: store.id,
      settlementId: settlement.settlement_id || `S-${settlement.id}`,
      paymentStatus: settlement.settlement_status === 'settled' ? 'Paid' : 'Pending',
      orders,
      grossAmount: finalTotalGrossAmount.toFixed(2), // ✅ Gross Amount: total_amount - tip_amount
      productValue: finalTotalProductValue.toFixed(2), // ✅ Product Value: sub_total
      totalPlatformCommission: roundedPlatformCommission.toFixed(2), // ✅ Platform Commission
      totalCommissionGst: roundedTaxAmount.toFixed(2), // ✅ Commission GST (tax_amount)
      totalTcs: roundedTcsAmount.toFixed(2), // ✅ TCS (tcs_amount)
      totalCharges: roundedCharges.toFixed(2), // ✅ Total Charges (TCS + Commission GST combined)
      settlementAmount: finalTotalNetPayout.toFixed(2),
    };

    const pdf = new PdfService();
    const outputPath = path.resolve(process.cwd(), "out", `settlement-invoice-${settlement.id}.pdf`);
    await pdf.generatePdfFromTemplate("settlement-invoice", invoiceData, undefined, outputPath);

    return outputPath;
  }

  /**
   * Calculate the actual settlement amount for a store based on order details
   * Applies commission, GST, and TCS deductions
   * Returns 0 if order is cancelled
   */
  private calculateSettlementAmount(order: Order, commissionRate: number = 8): number {
    // If order is cancelled, store payout should be zero
    if (order.status === 'cancelled') {
      // console.log(`🚫 Order ${order.id} is cancelled - returning settlement amount 0`);
      return 0;
    }

    // Product subtotal (tax-free product value) - base for commission calculation
    const productSubtotal = parseFloat(order.sub_total?.toString() || '0');
    // Product GST (CGST + SGST) - stored separately
    const productGst = parseFloat(order.tax_amount?.toString() || '0');

    // Platform commission from store config - calculated on tax-free subtotal
    const platformCommission = (productSubtotal * commissionRate) / 100;

    // Commission GST (18% on commission)
    const commissionGst = (platformCommission * 18) / 100;

    // TCS (1% of tax-free product subtotal)
    const tcs = (productSubtotal * 1) / 100;

    // Store settlement amount calculation
    // Store payout = Product Subtotal (tax-free) - Platform Commission - Commission GST (18%) - TCS (1%)
    const sellerTotalDeductions = platformCommission + commissionGst + tcs;
    const settlementAmount = productSubtotal - platformCommission - commissionGst - tcs;

    return parseFloat(settlementAmount.toFixed(2));
  }

  private getStateCode(stateName?: string): string {
    if (!stateName) return '-';
    const stateCodes: Record<string, string> = {
      'Andhra Pradesh': '37',
      'Arunachal Pradesh': '12',
      'Assam': '18',
      'Bihar': '10',
      'Chhattisgarh': '22',
      'Delhi': '07',
      'Goa': '30',
      'Gujarat': '24',
      'Haryana': '06',
      'Himachal Pradesh': '02',
      'Jharkhand': '20',
      'Karnataka': '29',
      'Kerala': '32',
      'Madhya Pradesh': '23',
      'Maharashtra': '27',
      'Manipur': '14',
      'Meghalaya': '17',
      'Mizoram': '15',
      'Nagaland': '13',
      'Odisha': '21',
      'Punjab': '03',
      'Rajasthan': '08',
      'Sikkim': '11',
      'Tamil Nadu': '33',
      'Telangana': '36',
      'Tripura': '16',
      'Uttar Pradesh': '09',
      'Uttarakhand': '05',
      'West Bengal': '19',
    };
    return stateCodes[stateName] ?? '-';
  }

  /**
   * Generate Excel report for a settlement
   * Creates 3 sheets: Settlement Summary, Per-Order Breakdown, Settlement Details
   */
  async generateSettlementExcelReport(settlementId: number): Promise<string> {
    const settlement = await this.storeSettlementRepository.findOne({
      where: { id: settlementId },
      relations: ['store', 'store.config', 'store.bankDetail', 'details', 'details.order'],
    });

    if (!settlement) {
      throw new NotFoundException(`Settlement with id ${settlementId} not found`);
    }

    return this.generateSettlementExcelReportInternal(settlement);
  }

  /**
   * Internal method to generate Excel report for a settlement
   * Creates 3 sheets: Settlement Summary, Per-Order Breakdown, Settlement Details
   */
  private async generateSettlementExcelReportInternal(settlement: StoreSettlement): Promise<string> {
    const workbook = XLSX.utils.book_new();

    // Get commission rate from store config
    const commissionRate = Number(settlement.store?.config?.order_commission_percentage ?? 8);

    // Calculate settlement breakup (summary)
    const details = settlement.details || [];
    const orderCount = details.length;
    const totalNetPayout = parseFloat(settlement.settlement_amount?.toString() || '0');
    
    // ✅ Match Invoice: Total Gross = Sum of Product Value (Tax Excluded) = Sum of sub_total
    // This matches the invoice calculation where Gross = productSubtotal
    const totalGross = details.reduce((sum, d) => {
      if (d.order && d.order.status !== 'cancelled') {
        return sum + parseFloat(d.order?.sub_total?.toString() || '0');
      }
      return sum;
    }, 0);

    // ✅ Fetch order_settlement records for accurate breakdown
    const orderIds = details.map((d) => d.order?.id).filter(Boolean) as number[];
    const orderSettlements = await this.orderSettlementRepository.find({
      where: { 
        order: { id: In(orderIds) },
        settled_by_type: SettledByType.STORE,
      },
      relations: ['order'],
    });
    const orderSettlementMap = new Map(orderSettlements.map((os) => [os.order.id, os]));

    // Calculate breakdown for each order using order_settlement data
    const orders = details.map((d) => {
      const order = d.order;
      if (!order || order.status === 'cancelled') {
        return {
          rawPlatformCommission: 0,
          rawCommissionGst: 0,
          rawTcs: 0,
          productSubtotal: 0,
        };
      }

      // Product subtotal (tax-free product value)
      const productSubtotal = parseFloat(order.sub_total?.toString() || '0');

      // ✅ Use order_settlement as authoritative source
      const os = orderSettlementMap.get(order.id);
      if (os) {
        const platformCommission = parseFloat(os.commission_amount?.toString() || '0');
        const commissionGst = parseFloat(os.tax_amount?.toString() || '0');
        const tcs = parseFloat(os.tcs_amount?.toString() || '0');
        
        return {
          rawPlatformCommission: platformCommission,
          rawCommissionGst: commissionGst,
          rawTcs: tcs,
          productSubtotal: productSubtotal,
        };
      }

      // Fallback: Calculate if order_settlement not available
      const platformCommission = (productSubtotal * commissionRate) / 100;
      const commissionGst = (platformCommission * 18) / 100;
      const tcs = (productSubtotal * 1) / 100;

      return {
        rawPlatformCommission: platformCommission,
        rawCommissionGst: commissionGst,
        rawTcs: tcs,
        productSubtotal: productSubtotal,
      };
    });

    // Calculate totals from raw per-order values
    const totalPlatformCommission = orders.reduce(
      (sum, o) => sum + Number(o.rawPlatformCommission ?? 0),
      0,
    );
    const totalCommissionGst = orders.reduce(
      (sum, o) => sum + Number(o.rawCommissionGst ?? 0),
      0,
    );
    const totalTcsAmount = orders.reduce(
      (sum, o) => sum + Number(o.rawTcs ?? 0),
      0,
    );

    // Round to 2 decimal places
    const roundedPlatformCommission = Math.round(totalPlatformCommission * 100) / 100;
    const roundedCommissionGst = Math.round(totalCommissionGst * 100) / 100;
    const roundedTcs = Math.round(totalTcsAmount * 100) / 100;

    // Sheet 1: Settlement Summary Breakup
    const orderIdsString = orderIds.map(id => String(id)).join(', ');
    const breakupData: Array<{ key: string; value: string }> = [
      { key: 'Total Orders', value: String(orderCount) },
      { key: 'Order IDs', value: orderIdsString || '-' },
      { key: 'Total Product Value (Tax Excluded)', value: totalGross.toFixed(2) },
      { key: 'Platform Commission', value: roundedPlatformCommission.toFixed(2) },
      { key: 'Commission GST', value: roundedCommissionGst.toFixed(2) },
      { key: 'TCS', value: roundedTcs.toFixed(2) },
      { key: 'Net Settlement Amount', value: totalNetPayout.toFixed(2) },
    ];

    const breakupArray = breakupData.map((item) => ({
      'Settlement Breakup': item.key,
      'Amount (₹)': item.value,
    }));

    const breakupSheet = XLSX.utils.json_to_sheet(breakupArray);
    breakupSheet['!cols'] = [{ wch: 35 }, { wch: 20 }];
    XLSX.utils.book_append_sheet(workbook, breakupSheet, 'Settlement Summary');

    // Sheet 2: Per-Order Breakdown
    const perOrderData: any[] = [];

    details.forEach((d) => {
      const order = d.order;
      if (!order) return;

      // Product subtotal (tax-free product value)
      const productSubtotal = parseFloat(order.sub_total?.toString() || '0');
      // Product GST (CGST + SGST) - stored separately
      const productGst = parseFloat(order.tax_amount?.toString() || '0');

      // ✅ Use order_settlement as authoritative source
      const os = orderSettlementMap.get(order.id);
      let platformCommission = 0;
      let commissionGst = 0;
      let tcs = 0;
      let netPayout = 0;

      if (os) {
        platformCommission = parseFloat(os.commission_amount?.toString() || '0');
        commissionGst = parseFloat(os.tax_amount?.toString() || '0');
        tcs = parseFloat(os.tcs_amount?.toString() || '0');
        netPayout = parseFloat(os.net_payout?.toString() || '0');
      } else {
        // Fallback: Calculate if order_settlement not available
        platformCommission = (productSubtotal * commissionRate) / 100;
        commissionGst = (platformCommission * 18) / 100;
        tcs = (productSubtotal * 1) / 100;
      const totalDeductions = platformCommission + commissionGst + tcs;
        netPayout = productSubtotal - totalDeductions;
      }

      const totalDeductions = platformCommission + commissionGst + tcs;
      
      // ✅ Match Invoice: Gross = Product Value (Tax Excluded) = sub_total
      const productValue = productSubtotal; // Product Value (Tax Excluded)

      // Round values to 2 decimal places
      const roundedGross = Math.round(productValue * 100) / 100;
      const roundedPlatformCommission = Math.round(platformCommission * 100) / 100;
      const roundedCommissionGst = Math.round(commissionGst * 100) / 100;
      const roundedTcs = Math.round(tcs * 100) / 100;
      const roundedCharges = Math.round(totalDeductions * 100) / 100;
      const roundedNet = Math.round(netPayout * 100) / 100;

      perOrderData.push({
        'Order ID': order.id,
        'Status': order.status || '-',
        'Product Value (Tax Excluded)': roundedGross.toFixed(2),
        'Platform Commission': roundedPlatformCommission.toFixed(2),
        'Commission GST': roundedCommissionGst.toFixed(2),
        'TCS': roundedTcs.toFixed(2),
        'Total Charges': roundedCharges.toFixed(2),
        'Net Payout': roundedNet.toFixed(2),
      });
    });

    if (perOrderData.length > 0) {
      const perOrderSheet = XLSX.utils.json_to_sheet(perOrderData);
      perOrderSheet['!cols'] = [
        { wch: 12 }, // Order ID
        { wch: 12 }, // Status
        { wch: 28 }, // Product Value (Tax Excluded)
        { wch: 20 }, // Platform Commission
        { wch: 18 }, // Commission GST
        { wch: 12 }, // TCS
        { wch: 18 }, // Total Charges
        { wch: 15 }, // Net Payout
      ];
      XLSX.utils.book_append_sheet(workbook, perOrderSheet, 'Per-Order Breakdown');
    }

    // Sheet 3: Settlement Details (Payment Info)
    const bankDetail = settlement.store?.bankDetail;
    const paymentMode = settlement.payment_mode || 'NEFT';
    const isUPI = paymentMode?.toUpperCase() === 'UPI';

    const paymentDetails = {
      'Invoice No': settlement.settlement_id || `S-${settlement.id}`,
      'Store Name': settlement.store?.name || '-',
      'Beneficiary Name': bankDetail?.account_holder_name || '-',
      'Bank Name': bankDetail?.bank_name || '-',
      'Settlement Type': paymentMode,
      'IFSC Code': bankDetail?.ifsc_code || '-',
      'Bank Account No': bankDetail?.account_number || '-',
      'UPI ID': isUPI ? (bankDetail?.upi_id || '-') : '-',
      'Settlement Amount': totalNetPayout.toFixed(2),
    };

    const paymentArray = [paymentDetails];
    const paymentSheet = XLSX.utils.json_to_sheet(paymentArray);
    paymentSheet['!cols'] = [
      { wch: 18 }, // Invoice No
      { wch: 30 }, // Store Name
      { wch: 30 }, // Beneficiary Name
      { wch: 20 }, // Bank Name
      { wch: 15 }, // Settlement Type
      { wch: 20 }, // IFSC Code
      { wch: 25 }, // Account No
      { wch: 20 }, // UPI ID
      { wch: 18 }, // Settlement Amount
    ];
    XLSX.utils.book_append_sheet(workbook, paymentSheet, 'Settlement Details');

    // Write to file
    const outputPath = path.resolve(process.cwd(), 'out', `settlement-report-${settlement.id}.xlsx`);
    await fs.mkdir(path.dirname(outputPath), { recursive: true });
    
    const buffer = XLSX.write(workbook, {
      type: 'buffer',
      bookType: 'xlsx',
    });

    await fs.writeFile(outputPath, buffer);
    return outputPath;
  }

  /**
   * Generate NEFT Excel export for selected store settlements (multi-store view)
   * Filters out stores with zero settlement amounts
   * Format matches Tazty Vendor Pay.xls template
   */
  async generateStoreSettlementsExcelExport(settlementIds?: number[]): Promise<string> {
    const logger = new Logger('StoreSettlementsExport');
    // Build query
    const query = this.storeSettlementRepository
      .createQueryBuilder('ss')
      .leftJoinAndSelect('ss.store', 'store')
      .leftJoinAndSelect('store.bankDetail', 'bankDetail')
      .leftJoinAndSelect('ss.details', 'details')
      .leftJoinAndSelect('details.order', 'order')
      .where('LOWER(store.organization_code) = :orgCode', { orgCode: 'tazty' });

    if (settlementIds && settlementIds.length > 0) {
      query.andWhere('ss.id IN (:...ids)', { ids: settlementIds });
    }

    const settlements = await query.getMany();

    if (!settlements || settlements.length === 0) {
      throw new NotFoundException('No settlements found for export');
    }

    // Filter out settlements with zero or near-zero amounts
    const nonZeroSettlements = settlements.filter(s => {
      const amount = parseFloat(s.settlement_amount?.toString() || '0');
      return amount > 0.01; // Filter out zero and negligible amounts
    });

    logger.log(`Filtered ${settlements.length - nonZeroSettlements.length} zero-amount settlements`);

    if (nonZeroSettlements.length === 0) {
      throw new BadRequestException('All selected settlements have zero settlement amount');
    }

    // Determine organization (only 'tazty' is allowed)
    const organization = await this.organizationRepository.findOne({
      where: { organization_code: 'tazty' },
    });

    if (!organization) {
      throw new NotFoundException(`Organization with code 'tazty' not found`);
    }

    const companyCode = organization.company_code || '';
    const bankCode = organization.bank_code || '';
    const companyAccount = organization.account_number;

    /** Same bank = first 4 IFSC chars match (bank code). IFT for internal/same-bank file rows; else NEFT. */
    const resolveNeftPaymentMode = (orgIfsc: string, vendorIfsc: string): 'IFT' | 'NEFT' => {
      const o = (orgIfsc || '').trim().toUpperCase();
      const v = (vendorIfsc || '').trim().toUpperCase();
      if (o.length >= 4 && v.length >= 4 && o.slice(0, 4) === v.slice(0, 4)) {
        return 'IFT';
      }
      return 'NEFT';
    };

    // Create workbook
    const workbook = XLSX.utils.book_new();

    /**
     * Build sheet to exactly match `Tazty Vendor Pay.xls`
     * Columns (0-based index):
     *  A(0) - Company Code              -> organization.company_code
     *  B(1) - Bank Code                 -> organization.bank_code
     *  C(2) - Payment Mode              -> 'IFT' if org vs vendor IFSC first 4 chars match (same bank), else 'NEFT'
     *  D(3) - (empty)
     *  E(4) - Date                      -> today (dd/MM/yyyy)
     *  F(5) - (empty)
     *  G(6) - Company A/c No            -> organization.account_number
     *  H(7) - Amount                    -> settlement_amount
     *  I(8) - (empty)
     *  J(9) - (empty)
     *  K(10) - Vendor Name              -> store.bankDetail.account_holder_name / store.name
     *  L(11) - (empty)
     *  M(12) - IFSC Vendor              -> store.bankDetail.ifsc_code
     *  N(13) - Account Number Vendor    -> store.bankDetail.account_number
     *  O–W   - (empty)
     *  X(23) - Narration (Settlement -Id) (Settlement -Date)
     *  Y(24) - Narration (Payment Status: Pending / Paid)
     */

    const today = new Date();
    const valueDate = today.toLocaleDateString('en-GB'); // dd/MM/yyyy

    const rows: (string | number)[][] = [];

    // Header row to match template
    const headerRow: (string | number)[] = [];
    headerRow[0] = 'Company Code';          // A
    headerRow[1] = 'Bank Code';             // B
    headerRow[2] = 'Payment Mode';          // C
    headerRow[3] = '';                      // D
    headerRow[4] = 'Date';                  // E
    headerRow[5] = '';                      // F
    headerRow[6] = 'Company A/c No';        // G
    headerRow[7] = 'Amount';                // H
    headerRow[8] = '';                      // I
    headerRow[9] = '';                      // J
    headerRow[10] = 'Vendor Name';          // K
    headerRow[11] = '';                     // L
    headerRow[12] = 'IFSC Vendor';          // M
    headerRow[13] = 'Account Number Vendor';// N
    // O–W blank
    headerRow[23] = 'Narration';              // X
    headerRow[24] = 'Narration';              // Y
    headerRow[25] = 'Invoice No';          // Z - For UTR upload matching (business settlement_id)
    headerRow[26] = 'UTR Number';          // AA - For accountant to fill

    rows.push(headerRow);

    nonZeroSettlements.forEach((settlement) => {
      const bankDetail = settlement.store?.bankDetail;
      const beneficiaryName =
        bankDetail?.account_holder_name || settlement.store?.name || '';
      const ifsc = bankDetail?.ifsc_code || '';
      const beneficiaryAccount = bankDetail?.account_number || '';

      const amount = parseFloat(
        settlement.settlement_amount?.toString() || '0',
      );

      const paymentMode = resolveNeftPaymentMode(
        organization.ifsc_code || '',
        ifsc,
      );

      const row: (string | number)[] = [];
      row[0] = companyCode;
      row[1] = bankCode;
      row[2] = paymentMode;
      // row[3] empty
      row[4] = valueDate;
      // row[5] empty
      row[6] = companyAccount;
      row[7] = Math.round(amount * 100) / 100; // numeric amount
      // row[8] empty (I)
      // row[9] empty (J)
      row[10] = beneficiaryName; // K - Vendor Name
      // row[11] empty (L)
      row[12] = ifsc; // M - IFSC Vendor
      row[13] = beneficiaryAccount; // N - Account Number Vendor

      // Narrations
      const settlementId = settlement.settlement_id || `S-${settlement.id}`;
      const statusText =
        settlement.settlement_status === 'settled' ? 'Paid' : 'Pending';

      // X - Narration (Settlement -Id) (Settlement -Date)
      row[23] = `Settlement -${settlementId} (${valueDate})`;
      // Y - Narration (Payment Status: <Status>)
      row[24] = `Payment Status: ${statusText}`;
      // Z - Invoice No (for bulk UTR upload matching)
      row[25] = settlementId;
      // AA - UTR Number (pre-filled if already settled, otherwise empty for accountant to fill)
      row[26] = settlement.settlement_reference_id || '';

      rows.push(row);
    });

    const worksheet = XLSX.utils.aoa_to_sheet(rows);

    // Optional: column widths roughly matching template spacing
    worksheet['!cols'] = [
      { wch: 10 }, // A - Company Code
      { wch: 8 },  // B - Bank Code
      { wch: 10 }, // C - Payment Mode
      { wch: 5 },  // D - empty
      { wch: 12 }, // E - Date
      { wch: 5 },  // F - empty
      { wch: 15 }, // G - Company Account
      { wch: 10 }, // H - Amount
      { wch: 5 },  // I - empty
      { wch: 5 },  // J - empty
      { wch: 18 }, // K - Vendor Name
      { wch: 5 },  // L - empty
      { wch: 15 }, // M - IFSC Vendor
      { wch: 18 }, // N - Account Number Vendor
      // rest default
    ];

    // Set the "Settlement-<Name>" header in column X (index 23) on first row only
    if (rows.length > 0) {
      const firstBeneficiary = rows[0][9] || '';
      const headerCellRef = XLSX.utils.encode_cell({ r: 0, c: 23 }); // X1
      worksheet[headerCellRef] = {
        t: 's',
        v: firstBeneficiary ? `Settlement-${firstBeneficiary}` : 'Settlement',
      } as any;
    }

    XLSX.utils.book_append_sheet(workbook, worksheet, 'NEFT Payment');

    // Write to file
    const outputPath = path.resolve(process.cwd(), 'out', `neft-payment-${Date.now()}.xlsx`);
    await fs.mkdir(path.dirname(outputPath), { recursive: true });
    const buffer = XLSX.write(workbook, {
      type: 'buffer',
      bookType: 'xlsx',
      cellStyles: true,
    });

    await fs.writeFile(outputPath, buffer);
    logger.log(`NEFT Excel export created: ${outputPath}`);
    return outputPath;
  }

  /**
   * Parse UTR sheet from uploaded Excel file
   * Expected columns: "Invoice No" (or legacy "Settlement ID") and "UTR Number"
   */
  async parseUtrSheet(file: Express.Multer.File): Promise<Array<{settlement_id: string, utr_number: string}>> {
    try {
      const workbook = XLSX.read(file.buffer, { type: 'buffer' });
      const sheetName = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[sheetName];
      const data = XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: null }) as any[];

      if (!data || data.length < 2) {
        throw new BadRequestException('Excel file must contain at least a header row and one data row');
      }

      // Find header row (first non-empty row)
      let headerRowIndex = 0;
      const headerRow = data[headerRowIndex] || [];
      
      // Normalize header keys (case-insensitive, trim whitespace)
      const normalizeKey = (key: string) => {
        if (!key) return null;
        return key.toString().trim().toLowerCase().replace(/\s+/g, '_');
      };

      // Find column indices
      let settlementIdColIndex = -1;
      let utrNumberColIndex = -1;

      headerRow.forEach((cell: any, index: number) => {
        const normalized = normalizeKey(cell);
        if (
          normalized &&
          (normalized.includes('settlement_id') ||
            normalized.includes('settlementid') ||
            normalized === 'invoice_no' ||
            normalized.includes('invoice_no'))
        ) {
          settlementIdColIndex = index;
        }
        if (normalized && (normalized.includes('utr_number') || normalized.includes('utrnumber') || normalized.includes('utr'))) {
          utrNumberColIndex = index;
        }
      });

      if (settlementIdColIndex === -1) {
        throw new BadRequestException(
          'Column "Invoice No" or "Settlement ID" not found in Excel file',
        );
      }
      if (utrNumberColIndex === -1) {
        throw new BadRequestException('Column "UTR Number" not found in Excel file');
      }

      // Parse data rows
      const mappings: Array<{settlement_id: string, utr_number: string}> = [];
      for (let i = 1; i < data.length; i++) {
        const row = data[i] || [];
        const settlementId = row[settlementIdColIndex];
        const utrNumber = row[utrNumberColIndex];

        // Skip empty rows
        if (!settlementId && !utrNumber) continue;

        // Validate settlement ID
        if (!settlementId || !settlementId.toString().trim()) {
          continue; // Skip rows without settlement ID
        }

        // Validate UTR number
        if (!utrNumber || !utrNumber.toString().trim()) {
          continue; // Skip rows without UTR number
        }

        mappings.push({
          settlement_id: settlementId.toString().trim(),
          utr_number: utrNumber.toString().trim(),
        });
      }

      if (mappings.length === 0) {
        throw new BadRequestException('No valid settlement ID and UTR number pairs found in Excel file');
      }

      return mappings;
    } catch (error) {
      if (error instanceof BadRequestException) {
        throw error;
      }
      this.logger.error('Error parsing UTR sheet:', error);
      throw new BadRequestException(`Failed to parse Excel file: ${error.message}`);
    }
  }

  /**
   * Bulk settle settlements by UTR mappings
   */
  async bulkSettleByUtrMappings(
    mappings: Array<{settlement_id: string, utr_number: string}>,
    user?: any
  ) {
    const results = {
      success: 0,
      failed: 0,
      notFound: 0,
      alreadySettled: 0,
      invalidStatus: 0,
      details: [] as Array<{settlement_id: string, status: string, message?: string, error?: string}>,
    };

    for (const mapping of mappings) {
      try {
        // Find settlement by settlement_id
        const settlement = await this.storeSettlementRepository.findOne({
          where: { settlement_id: mapping.settlement_id },
          relations: ['store', 'details', 'details.order'],
        });

        if (!settlement) {
          results.notFound++;
          results.details.push({
            settlement_id: mapping.settlement_id,
            status: 'not_found',
            error: `No settlement found for invoice no "${mapping.settlement_id}"`,
          });
          continue;
        }

        // Validate status - must be "invoiced"
        if (settlement.settlement_status.toLowerCase() !== 'invoiced') {
          if (settlement.settlement_status.toLowerCase() === 'settled') {
            results.alreadySettled++;
            results.details.push({
              settlement_id: mapping.settlement_id,
              status: 'already_settled',
              message: `Invoice "${mapping.settlement_id}" is already settled`,
            });
          } else {
            results.invalidStatus++;
            results.details.push({
              settlement_id: mapping.settlement_id,
              status: 'invalid_status',
              error: `Invoice "${mapping.settlement_id}" has status "${settlement.settlement_status}", expected "invoiced"`,
            });
          }
          continue;
        }

        // Update settlement with UTR number and mark as settled
        await this.updateSettlementStatus(
          settlement.id,
          {
            status: SettlementStatus.Settled,
            settlement_reference_id: mapping.utr_number,
            payment_mode: 'NEFT', // Default to NEFT for bulk uploads
          },
          user
        );

        results.success++;
        results.details.push({
          settlement_id: mapping.settlement_id,
          status: 'success',
          message: `Invoice "${mapping.settlement_id}" marked as settled with UTR "${mapping.utr_number}"`,
        });
      } catch (error) {
        results.failed++;
        results.details.push({
          settlement_id: mapping.settlement_id,
          status: 'failed',
          error: error.message || 'Unknown error',
        });
        this.logger.error(`Error processing settlement ${mapping.settlement_id}:`, error);
      }
    }

    return results;
  }

  /**
   * Bulk settle by UTR sheet - main entry point
   */
  async bulkSettleByUtrSheet(file: Express.Multer.File, user?: any) {
    // Parse the Excel file
    const mappings = await this.parseUtrSheet(file);

    // Process the mappings
    const results = await this.bulkSettleByUtrMappings(mappings, user);

    return ResponseDto.successResponse('Bulk settlement completed', results);
  }
}
