import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { CreateSettlementDto, CreateStoreSettlementDto, UpdateSettlementStatusDto } from './dto/create-settlement.dto';
import { UpdateSettlementDto } from './dto/update-settlement.dto';
import { InjectRepository } from '@nestjs/typeorm';
import { Settlement } from './entities/settlement.entity';
import { Brackets, DataSource, In, Repository } from 'typeorm';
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
import { OrderSettlement } from './entities/order-settlement.entity';
import { MailService } from 'src/shared/mail.service';
import * as XLSX from 'xlsx-js-style';
import * as fs from 'fs/promises';

@Injectable()
export class SettlementsService {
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

    private readonly mailService: MailService,
  ) { }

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

    // ✅ NEW LOGIC: Only include orders with pending order_settlement records
    const pendingOrderSettlementSubQuery = mainQB.subQuery()
      .select('1')
      .from('order_settlement', 'os_pending')
      .where('os_pending.orderId = o.id')
      .andWhere('os_pending.settlement_status = :pendingStatus')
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
      .andWhere(`NOT EXISTS (${settledOrdersSubQuery})`)
      .andWhere(`NOT EXISTS (${ordersInSettlementSubQuery})`)
      .andWhere(`EXISTS (${pendingOrderSettlementSubQuery})`)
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
        'o.status AS order_status',
        'o.total_amount AS total_amount',
        'o.payment_method AS payment_method',
        'o.created_at AS order_created_at',
        'o."storeId" AS store_id',
        'o.shipping_charge AS shipping_charge',
        'o.tip_amount AS tip_amount',
        'o.order_through AS order_through',
        'o.buyer_app_settlement_config AS buyer_app_settlement_config',
        'oi.total_price AS item_amount',
      ]);

    // Debug: Log the SQL query
    console.log('🔍 ELIGIBLE ORDERS SQL:', finalQuery.getSql());
    console.log('🔍 PARAMETERS:', finalQuery.getParameters());

    const orderRows: any[] = await finalQuery.getRawMany();

    console.log(`🔍 FOUND ${orderRows.length} eligible orders:`, orderRows.map(r => r.order_id));

    if (orderRows.length === 0) {
      return new ResponseDto(true, 'No eligible orders found', 200, { settlements: [] });
    }

    const eligibleOrderIds = [...new Set(orderRows.map(o => o.order_id))];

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
        'o.total_amount AS total_amount',
        'o.payment_method AS payment_method',
        'o."storeId" AS store_id',
        'o.shipping_charge AS shipping_charge',
        'o.tip_amount AS tip_amount',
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
      console.log('📊 calculateBreakdown called for order:', orderData.order_id, orderData);

      // Check if order is cancelled - if so, return all zeros
      const isCancelled = orderData.order_status === 'cancelled' || orderData.status === 'cancelled';
      if (isCancelled) {
        console.log('🚫 Order is cancelled - returning all zero amounts');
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
      const isCODPayment = orderData.payment_method === 'cash' || orderData.payment_method === 'cod';

      console.log('💰 Calculation inputs:', {
        totalCustomerPayment,
        deliveryChargesInclusive,
        tipAmount,
        isCODPayment
      });

      // Calculate delivery charges excluding GST
      const deliveryCharges = deliveryChargesInclusive / 1.18;
      const deliveryGst = deliveryChargesInclusive - deliveryCharges;

      // Product value (excluding delivery charges and tip amount)
      const productValue = totalCustomerPayment - deliveryChargesInclusive - tipAmount;

      // Platform commission from store config (default 8% if no store config)
      const commissionRate = storeConfigMap.get(orderData.store_id) ?? 8;
      const platformCommission = (productValue * commissionRate) / 100;

      // Commission GST (18% on commission)
      const commissionGst = (platformCommission * 18) / 100;

      // TCS (1% of product value)
      const tcs = (productValue * 1) / 100;

      // ONDC Buyer App Finder Fee (if applicable)
      let buyerAppFee = 0;
      if (orderData.buyer_app_settlement_config &&
          orderData.buyer_app_settlement_config.buyer_app_finder_fee_type === 'percent') {
        buyerAppFee = (productValue * parseFloat(orderData.buyer_app_settlement_config.buyer_app_finder_fee_amount)) / 100;
      }

      // Payment gateway charges (1.5% if not COD)
      const paymentGatewayRate = isCODPayment ? 0 : 1.5;
      const paymentGateway = (totalCustomerPayment * paymentGatewayRate) / 100;
      const paymentGatewayGst = (paymentGateway * 18) / 100;

      // Store settlement amount calculation (deductions from store)
      const sellerTotalDeductions = platformCommission + commissionGst + tcs;
      const settlementAmount = productValue - sellerTotalDeductions;

      const breakdown = {
        productValue: parseFloat(productValue.toFixed(2)),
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

      console.log('✅ Breakdown calculated:', breakdown);
      return breakdown;
    };

    const orderAggregationMap = new Map<number, {
      source: string;
      order_id: number;
      amount: number;
      status: string;
      payment_method: string;
      created_at: Date;
      gross_amount: number;
      breakdown?: any;
    }>();

    for (const orderItem of orderRows) {
      const orderId = orderItem.order_id;
      const amount = parseFloat(orderItem.total_amount || '0');

      if (!orderAggregationMap.has(orderId)) {
        // Calculate breakdown for this order
        const breakdown = calculateBreakdown(orderItem);

        orderAggregationMap.set(orderId, {
          source: 'order',
          order_id: orderId,
          amount: breakdown.settlementAmount,
          status: orderItem.order_status,
          payment_method: orderItem.payment_method,
          created_at: orderItem.order_created_at,
          gross_amount: 0,
          breakdown: breakdown,
        });
      }

      const entry = orderAggregationMap.get(orderId)!;
      if (orderItem.order_status === 'completed') {
        entry.gross_amount = amount;
      } else if (orderItem.order_status === 'cancelled') {
        // For cancelled orders, gross amount should be zero (no amount added to settlement)
        entry.gross_amount = 0;
      }
    }

    for (const invoiceItem of invoiceRows) {
      const orderId = invoiceItem.order_id;
      const invoiceAmount = parseFloat(invoiceItem.total_amount || '0');

      if (!orderAggregationMap.has(orderId)) {
        // Calculate breakdown for this invoice order
        const breakdown = calculateBreakdown(invoiceItem);

        orderAggregationMap.set(orderId, {
          source: 'invoice',
          order_id: orderId,
          amount: breakdown.settlementAmount,
          status: invoiceItem.status,
          payment_method: invoiceItem.payment_method,
          created_at: invoiceItem.created_at,
          gross_amount: 0,
          breakdown: breakdown,
        });
      }

      const entry = orderAggregationMap.get(orderId)!;

      if (invoiceItem.status === 'rejected') {
        entry.gross_amount = invoiceAmount;
      } else if (
        invoiceItem.status === 'return-delivered' ||
        invoiceItem.status === 'liquidated'
      ) {
        for (const [orderId, adjustment] of returnAdjustments.entries()) {
          if (orderAggregationMap.has(orderId)) {
            const entry = orderAggregationMap.get(orderId)!;
            entry.gross_amount = invoiceItem.total_amount - adjustment;
          }
        }
      }
    }

    const settlements = Array.from(orderAggregationMap.values());

    console.log('📦 Total settlements to return:', settlements.length);
    if (settlements.length > 0) {
      console.log('🔍 First settlement (full):', JSON.stringify(settlements[0], null, 2));
      console.log('✅ First settlement has breakdown?', !!settlements[0]?.breakdown);
    }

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
    limit: number = 10
  ) {
    const queryBuilder = this.storeSettlementRepository
      .createQueryBuilder('ss')
      .leftJoinAndSelect('ss.store', 'store')
      .leftJoinAndSelect('store.bankDetail', 'bankDetail')
      .leftJoinAndSelect('store.config', 'config')
      .leftJoinAndSelect('ss.details', 'details')
      .leftJoinAndSelect('details.order', 'order')
      .orderBy('ss.created_at', 'DESC');

    if (storeId) {
      queryBuilder.andWhere('ss.storeId = :storeId', { storeId });
    }

    if (status) {
      queryBuilder.andWhere('ss.settlement_status = :status', { status });
    }

    const [settlements, total] = await queryBuilder
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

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

  async storeSettlementCreate(storeSettlementCreate: CreateStoreSettlementDto, user?: any) {
    const store = await this.storeRepository.findOne({
      where: { id: storeSettlementCreate.storeId },
      relations: ['config'],
    });
    if (!store) {
      throw new NotFoundException(`Store with id ${storeSettlementCreate.storeId} not found`);
    }

    // Get commission rate from store config, default to 8% if not set
    const commissionRate = Number(store.config?.order_commission_percentage ?? 8);

    const orderIds = storeSettlementCreate.details?.map((d) => d.orderId) || [];
    if (orderIds.length === 0) {
      throw new BadRequestException('No order IDs provided in details');
    }

    const orders = await this.orderRepository.find({
      where: { id: In(orderIds) },
    });

    if (orders.length !== orderIds.length) {
      const foundIds = orders.map((o) => o.id);
      const missingIds = orderIds.filter((id) => !foundIds.includes(id));
      throw new NotFoundException(`Orders not found: ${missingIds.join(', ')}`);
    }

    // Query order settlements - filter for STORE type settlements only
    let orderSettlements = await this.orderSettlementRepository
      .createQueryBuilder('os')
      .leftJoinAndSelect('os.order', 'order')
      .where('order.id IN (:...orderIds)', { orderIds })
      .andWhere('os.settled_by_type = :type', { type: 'store' })
      .getMany();

    // ✅ AUTO-CREATE: If order_settlement records don't exist, create them
    if (orderSettlements.length !== orderIds.length) {
      const existingIds = orderSettlements.map((os) => os.order.id);
      const missingIds = orderIds.filter((id) => !existingIds.includes(id));

      console.log(`⚠️ [CREATE] Creating missing order_settlement records for orders: ${missingIds.join(', ')}`);

      // Create missing order_settlement records
      const missingOrders = orders.filter(o => missingIds.includes(o.id));
      const newOrderSettlements = missingOrders.map(order => {
        const os = new OrderSettlement();
        os.order = order;
        os.settled_by = 'store';
        os.settled_status = 'pending';
        os.payment_type = order.payment_method || 'online';
        os.settled_by_type = 'STORE' as any;
        os.charges = 0;
        os.gross = parseFloat(order.total_amount?.toString() || '0');
        os.net_payout = parseFloat(order.total_amount?.toString() || '0');
        os.tcs_amount = 0;
        return os;
      });

      const savedSettlements = await this.orderSettlementRepository.save(newOrderSettlements);
      orderSettlements.push(...savedSettlements);

      console.log(`✅ [CREATE] Created ${newOrderSettlements.length} order_settlement record(s)`);
    }

    const orderMap = new Map(orders.map((o) => [o.id, o]));
    const orderSettlementMap = new Map(orderSettlements.map((os) => [os.order.id, os]));

    let totalGross = 0;
    let totalSettlement = 0;

    const details = storeSettlementCreate.details.map((d) => {
      const order = orderMap.get(d.orderId);
      const os = orderSettlementMap.get(d.orderId);

      if (!order || !os) {
        throw new NotFoundException(`Missing data for order ${d.orderId}`);
      }

      const orderAmount = Number(order.total_amount) || 0;
      const tipAmount = Number(order.tip_amount) || 0;
      // Calculate actual settlement amount using the breakdown logic
      const settleAmount = this.calculateSettlementAmount(order);
      
      // If order is cancelled, no amount should be added to settlement (gross and settlement both zero)
      if (order.status === 'cancelled') {
        // Don't add anything to totals for cancelled orders
        totalGross += 0;
        totalSettlement += 0;
      } else {
        // Gross amount should exclude tip amount
        totalGross += (orderAmount - tipAmount);
        totalSettlement += settleAmount;
      }

      return this.storeSettlementDetailRepository.create({
        settlement: { id: 0 } as any, // assign later
        order: { id: order.id } as any,
        settle_amount: settleAmount,
      });
    });

    const settlement = this.storeSettlementRepository.create({
      store,
      gross_amount: totalGross,
      settlement_amount: totalSettlement,
      settlement_type: storeSettlementCreate.settlement_type,
      created_by: user?.id,
      updated_by: user?.id,
    });

    const savedSettlement = await this.storeSettlementRepository.save(settlement);

    details.forEach((detail) => (detail.settlement = { id: savedSettlement.id } as any));
    await this.storeSettlementDetailRepository.save(details);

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

    // ✅ VALIDATION: Check if orders are already settled in order_settlement
    const alreadySettledOrders = await this.orderSettlementRepository.find({
      where: {
        order: { id: In(orderIds) },
        settled_status: 'settled'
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

    // Get existing order_settlement records
    const orderSettlements = await this.orderSettlementRepository.find({
      where: { order: { id: In(orderIds) } },
      relations: ['order'],
    });

    // ✅ AUTO-CREATE: If order_settlement records don't exist, create them
    if (orderSettlements.length !== orderIds.length) {
      const existingIds = orderSettlements.map((os) => os.order.id);
      const missingIds = orderIds.filter((id) => !existingIds.includes(id));

      console.log(`⚠️ Creating missing order_settlement records for orders: ${missingIds.join(', ')}`);

      // Create missing order_settlement records
      const missingOrders = orders.filter(o => missingIds.includes(o.id));
      const newOrderSettlements = missingOrders.map(order => {
        const os = new OrderSettlement();
        os.order = order;
        os.settled_by = 'store';
        os.settled_status = 'pending';
        os.payment_type = order.payment_method || 'online';
        os.settled_by_type = 'STORE' as any;
        os.charges = 0;
        os.gross = parseFloat(order.total_amount?.toString() || '0');
        os.net_payout = parseFloat(order.total_amount?.toString() || '0');
        os.tcs_amount = 0;
        return os;
      });

      const savedSettlements = await this.orderSettlementRepository.save(newOrderSettlements);
      orderSettlements.push(...savedSettlements);

      console.log(`✅ Created ${newOrderSettlements.length} order_settlement record(s)`);
    }

    const orderMap = new Map(orders.map((o) => [o.id, o]));
    const orderSettlementMap = new Map(orderSettlements.map((os) => [os.order.id, os]));

    let totalGross = 0;
    let totalSettlement = 0;

    const newDetails = dto.details.map((d) => {
      const order = orderMap.get(d.orderId);
      const os = orderSettlementMap.get(d.orderId);

      if (!order || !os) {
        throw new NotFoundException(`Missing data for order ${d.orderId}`);
      }

      const orderAmount = Number(order.total_amount) || 0;
      const tipAmount = Number(order.tip_amount) || 0;
      // Calculate actual settlement amount using the breakdown logic
      const settleAmount = this.calculateSettlementAmount(order, commissionRate);
      
      // If order is cancelled, no amount should be added to settlement (gross and settlement both zero)
      if (order.status === 'cancelled') {
        // Don't add anything to totals for cancelled orders
        totalGross += 0;
        totalSettlement += 0;
      } else {
        // Gross amount should exclude tip amount
        totalGross += (orderAmount - tipAmount);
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

  async updateSettlementStatus(id: number, dto: UpdateSettlementStatusDto, user?: any) {
    const settlement = await this.storeSettlementRepository.findOne({
      where: { id },
    });

    if (!settlement) {
      throw new NotFoundException(`Settlement with id ${id} not found`);
    }

    const validTransitions: Record<string, string[]> = {
      draft: ['ready', 'voided'],
      ready: ['invoiced', 'voided'],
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
        console.log(`🔍 [SETTLED] Updating order_settlement for order IDs:`, orderIds);

        // First, check if order_settlement records exist for these orders
        const existingRecords = await this.orderSettlementRepository.find({
          where: { order: { id: In(orderIds) } },
          relations: ['order'],
        });

        console.log(`📊 Found ${existingRecords.length} order_settlement records:`,
          existingRecords.map(r => ({
            id: r.id,
            orderId: r.order.id,
            settled_by: r.settled_by,
            current_status: r.settled_status
          }))
        );

        if (existingRecords.length === 0) {
          console.warn(`⚠️ No order_settlement records found for these orders. They need to be created first.`);
        } else {
          // Update order_settlement status to 'settled'
          const updateResult = await this.orderSettlementRepository
            .createQueryBuilder()
            .update()
            .set({
              settled_status: 'settled',
              updated_at: new Date()
            })
            .where('orderId IN (:...orderIds)', { orderIds })
            .andWhere('settled_by = :settledBy', { settledBy: 'store' })
            .execute();

          console.log(`✅ Updated ${updateResult.affected} order_settlement record(s) to 'settled'`);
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
          const excelPath = await this.generateSettlementExcelReport(fullSettlement);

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

          // For testing: use test email; in production, use store email
          // TODO: Uncomment the line below for production and comment out the test email line
          const recipientEmail = store.address?.email || store.owner_email || 'support@valardigital.in';
          

          const settlementDetails = {
            orgCode: store.organization_code || 'valar',
            storeName: store.name || store.display_name || 'Store',
            settlementId: fullSettlement.id,
            settlementReferenceId: fullSettlement.settlement_reference_id || `SN${String(fullSettlement.id).padStart(3, '0')}`,
            settlementDate,
            paymentMode: fullSettlement.payment_mode || 'NEFT',
            orderCount,
            grossAmount: parseFloat(fullSettlement.gross_amount?.toString() || '0').toFixed(2),
            settlementAmount: parseFloat(fullSettlement.settlement_amount?.toString() || '0').toFixed(2),
          };

          // Send email with attachments
          await this.mailService.settlementNotification(
            recipientEmail,
            settlementDetails,
            [
              {
                filename: `settlement-invoice-${fullSettlement.id}.pdf`,
                path: pdfPath,
              },
              {
                filename: `settlement-report-${fullSettlement.id}.xlsx`,
                path: excelPath,
              },
            ],
          );

          console.log(`✅ Settlement notification email sent to ${recipientEmail}`);
        }
      } catch (error) {
        console.error(`❌ Failed to send settlement notification email:`, error);
        // Don't throw error - settlement status update should succeed even if email fails
      }
    }

    // ✅ NEW: When marking as VOIDED, release orders and reset order_settlement
    if (dto.status.toLowerCase() === 'voided') {
      if (settlementWithDetails?.details && settlementWithDetails.details.length > 0) {
        const orderIds = settlementWithDetails.details.map(d => d.order.id);
        console.log(`🔍 [VOIDED] Releasing orders and resetting status for IDs:`, orderIds);

        // Delete store_settlement_detail records to release orders
        await this.storeSettlementDetailRepository
          .createQueryBuilder()
          .delete()
          .where('settlementId = :settlementId', { settlementId: id })
          .execute();

        console.log(`🗑️ Deleted store_settlement_detail records for settlement ${id}`);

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

        console.log(`✅ Reset ${resetResult.affected} order_settlement record(s) to 'pending'`);
        console.log(`✅ Orders are now eligible for new settlements`);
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

    // Allow invoice generation for invoiced and post-invoiced statuses
    const allowedStatuses = ['invoiced', 'disbursement_in_progress', 'partially_settled', 'settled'];
    if (!allowedStatuses.includes(settlement.settlement_status))
      throw new NotFoundException(`Settlement ${id} cannot generate invoice because status is '${settlement.settlement_status}'`);

    // ✅ VALIDATION: Check if any orders are already settled or in other invoiced settlements
    const orderIds = settlement.details.map((d) => d.order.id);

    const ordersInOtherInvoicedSettlements = await this.storeSettlementDetailRepository
      .createQueryBuilder('detail')
      .innerJoin('detail.settlement', 's')
      .where('detail.orderId IN (:...orderIds)', { orderIds })
      .andWhere('s.id != :settlementId', { settlementId: id })
      .andWhere('s.settlement_status IN (:...statuses)', {
        statuses: ['invoiced', 'disbursement_in_progress', 'partially_settled', 'settled']
      })
      .select(['detail.orderId', 's.id', 's.settlement_status'])
      .getRawMany();

    if (ordersInOtherInvoicedSettlements.length > 0) {
      const conflictDetails = ordersInOtherInvoicedSettlements.map(
        (o) => `Order ${o.detail_orderId} in Settlement #${o.s_id} (${o.s_settlement_status})`
      );
      throw new BadRequestException(
        `Cannot generate invoice - Orders already in other settlements: ${conflictDetails.join(', ')}`
      );
    }

    const alreadySettledOrders = await this.orderSettlementRepository.find({
      where: {
        order: { id: In(orderIds) },
        settled_status: 'settled'
      },
      relations: ['order'],
    });

    if (alreadySettledOrders.length > 0) {
      const settledOrderIds = alreadySettledOrders.map((os) => os.order.id);
      throw new BadRequestException(
        `Cannot generate invoice - Orders already settled: ${settledOrderIds.join(', ')}`
      );
    }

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
    const invoiceNumber = `INV-${settlement.id}-${Date.now()}`;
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

    // Debug logging - comprehensive check
    console.log('📄 Invoice Generation - Store Data:', {
      storeId: store.id,
      hasAddress: !!store.address,
      addressPhone: store.address?.phone_number,
      ownerPhone: store.owner_phone_number,
      hasBankDetail: !!store.bankDetail,
      bankDetailPan: store.bankDetail?.pan_number,
      hasKycDocument: !!store.kycDocument,
      kycPanCard: store.kycDocument?.pan_card, // Should NOT be used - this is a URL
      kycOwnerPanCard: store.kycDocument?.owner_pan_card, // Should NOT be used - this is a URL
    });

    // Get commission rate from store config, default to 8% if not set
    const commissionRate = Number(store.config?.order_commission_percentage ?? 8);

    const orderIds = settlement.details.map((d) => d.order.id);
    const orderSettlements = await this.orderSettlementRepository.find({
      where: { order: { id: In(orderIds) } },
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
    const orders = settlement.details.map((d) => {
      const order = d.order;
      const os = orderSettlements.find((o) => o.order.id === d.order.id);
      
      if (!order) {
        return {
          orderId: d.order.id,
          orderAmount: this.toNumber(d.settle_amount).toFixed(2), // Convert to number and format
          gross: this.toNumber(os?.gross).toFixed(2),
          charges: this.toNumber(os?.charges).toFixed(2),
          tcsAmount: this.toNumber(os?.tcs_amount).toFixed(2),
          netPayout: this.toNumber(os?.net_payout).toFixed(2),
          settledBy: os?.settled_by ?? '-',
          paymentType: os?.payment_type ?? '-',
        };
      }

      // If order is cancelled, return all zeros but still include the order
      if (order.status === 'cancelled') {
        return {
          orderId: d.order.id,
          orderAmount: '0.00', // Order Amount should be 0 for cancelled orders - format with 2 decimals
          gross: '0.00', // Gross should be 0 - format with 2 decimals
          charges: '0.00', // Charges should be 0 - format with 2 decimals
          tcsAmount: '0.00', // TCS should be 0 - format with 2 decimals
          netPayout: '0.00', // Net Payout should be 0 - format with 2 decimals
          settledBy: os?.settled_by ?? '-',
          paymentType: os?.payment_type ?? '-',
          // raw values for accurate aggregation (all zeros)
          rawPlatformCommission: 0,
          rawCommissionGst: 0,
          rawTcs: 0,
        };
      }

      // Calculate breakdown for display
      const totalCustomerPayment = parseFloat(order.total_amount?.toString() || '0');
      const deliveryChargesInclusive = parseFloat(order.shipping_charge?.toString() || '0');
      const tipAmount = parseFloat(order.tip_amount?.toString() || '0');
      const productValue = totalCustomerPayment - deliveryChargesInclusive - tipAmount;
      
      // Calculate actual deductions
      const platformCommission = (productValue * commissionRate) / 100;
      const commissionGst = (platformCommission * 18) / 100;
      const tcs = (productValue * 1) / 100;
      
      const totalDeductions = platformCommission + commissionGst + tcs;
      const netPayout = productValue - totalDeductions;

      // Round values to 2 decimal places for display
      const roundedGross = Math.round(productValue * 100) / 100;
      const roundedCharges = Math.round(totalDeductions * 100) / 100; // include TCS in Charges column
      const roundedTcs = Math.round(tcs * 100) / 100;
      const roundedNet = Math.round(netPayout * 100) / 100;

      return {
        orderId: d.order.id,
        orderAmount: this.toNumber(d.settle_amount).toFixed(2), // Format with 2 decimals
        gross: roundedGross.toFixed(2), // Product value (excluding delivery) - format with 2 decimals
        charges: roundedCharges.toFixed(2),      // Total charges (Commission + GST + TCS) - format with 2 decimals
        tcsAmount: roundedTcs.toFixed(2),        // Keep TCS separately for summary breakdown - format with 2 decimals
        netPayout: roundedNet.toFixed(2), // Format with 2 decimals
        settledBy: os?.settled_by ?? '-',
        paymentType: os?.payment_type ?? '-',
        // raw values for accurate aggregation
        rawPlatformCommission: platformCommission,
        rawCommissionGst: commissionGst,
        rawTcs: tcs,
      };
    });

    // Calculate totals from raw per-order values (avoid rounding drift)
    const totalPlatformCommission = orders.reduce(
      (sum, o) => sum + Number(o.rawPlatformCommission ?? 0),
      0,
    );
    const totalCommissionGst = orders.reduce(
      (sum, o) => sum + Number(o.rawCommissionGst ?? 0),
      0,
    );
    const totalTcsAmount = orders.reduce(
      (sum, o) => sum + Number(o.rawTcs ?? o.tcsAmount ?? 0),
      0,
    );
    
    // Round to 2 decimal places
    const roundedPlatformCommission = Math.round(totalPlatformCommission * 100) / 100;
    const roundedCommissionGst = Math.round(totalCommissionGst * 100) / 100;
    const roundedTcs = Math.round(totalTcsAmount * 100) / 100;
    
    // Verify calculation: Gross (product value) - Commission - GST - TCS should equal Net Settlement
    const calculatedNet = totalGross - roundedPlatformCommission - roundedCommissionGst - roundedTcs;
    const difference = Math.abs(calculatedNet - totalNetPayout);
    
    // If there's a rounding difference, adjust it
    let otherCharges = 0;
    if (difference > 0.01) {
      otherCharges = totalGross - totalNetPayout - roundedPlatformCommission - roundedCommissionGst - roundedTcs;
      otherCharges = Math.round(otherCharges * 100) / 100;
    }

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
          console.warn(`⚠️ PAN format invalid: "${pan}" - should be 5 letters + 4 digits + 1 letter`);
        }
      } else if (isUrl) {
        console.warn(`⚠️ PAN appears to be a URL/path: "${pan.substring(0, 50)}..." - rejecting`);
      } else {
        console.warn(`⚠️ PAN length invalid: "${pan}" - should be 10 characters, got ${pan.length}`);
      }
    } else {
      console.warn('⚠️ bankDetail.pan_number is missing or null');
    }
    
    // If bankDetail pan_number is not valid, do NOT fallback to kycDocument fields (they are URLs)
    if (panNumber === '-') {
      console.error('❌ PAN number not found or invalid in bankDetail.pan_number. kycDocument fields contain URLs and should NOT be used.');
    }

    console.log('📄 Invoice Data - Contact Info:', {
      phoneNumber,
      panNumber,
      email: address?.email,
      ownerPhone: store.owner_phone_number, // Primary source for phone
      hasBankDetail: !!bankDetail,
      bankDetailPan: bankDetail?.pan_number, // Primary source for PAN
      kycPanCard: kyc?.pan_card, // This should NOT be used (contains URL)
      kycOwnerPanCard: kyc?.owner_pan_card, // This should NOT be used (contains URL)
    });

    const invoiceData: any = {
      invoiceNumber,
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
      settlementType: settlement.settlement_type,
      orders,
      grossAmount: totalGross.toFixed(2),
      totalPlatformCommission: roundedPlatformCommission.toFixed(2),
      totalCommissionGst: roundedCommissionGst.toFixed(2),
      totalTcsAmount: roundedTcs.toFixed(2),
      otherCharges: otherCharges.toFixed(2),
      showOtherCharges: Math.abs(otherCharges) > 0.01,
      settlementAmount: totalNetPayout.toFixed(2),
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
      console.log(`🚫 Order ${order.id} is cancelled - returning settlement amount 0`);
      return 0;
    }

    const totalCustomerPayment = parseFloat(order.total_amount?.toString() || '0');
    const deliveryChargesInclusive = parseFloat(order.shipping_charge?.toString() || '0');

    // Product value (excluding delivery charges)
    const productValue = totalCustomerPayment - deliveryChargesInclusive;

    // Platform commission from store config
    const platformCommission = (productValue * commissionRate) / 100;

    // Commission GST (18% on commission)
    const commissionGst = (platformCommission * 18) / 100;

    // TCS (1% of product value)
    const tcs = (productValue * 1) / 100;

    // Store settlement amount calculation (deductions from store)
    const sellerTotalDeductions = platformCommission + commissionGst + tcs;
    const settlementAmount = productValue - sellerTotalDeductions;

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
  private async generateSettlementExcelReport(settlement: StoreSettlement): Promise<string> {
    const workbook = XLSX.utils.book_new();

    // Get commission rate from store config
    const commissionRate = Number(settlement.store?.config?.order_commission_percentage ?? 8);

    // Calculate settlement breakup (summary)
    const details = settlement.details || [];
    let totalDeliveryCharges = 0;
    let totalTipAmount = 0;
    const orderIds: string[] = [];
    
    details.forEach((d) => {
      if (d.order) {
        const deliveryCharges = parseFloat(d.order.shipping_charge?.toString() || '0');
        const tipAmount = parseFloat(d.order.tip_amount?.toString() || '0');
        totalDeliveryCharges += deliveryCharges;
        totalTipAmount += tipAmount;
        if (d.order.id !== undefined && d.order.id !== null) {
          orderIds.push(String(d.order.id));
        }
      }
    });

    const orderCount = details.length;
    // Calculate total from order amounts (gross_amount in DB already excludes tip after our update)
    const totalGrossWithDeliveryAndTip = details.reduce((sum, d) => {
      return sum + parseFloat(d.order?.total_amount?.toString() || '0');
    }, 0);
    const totalNetPayout = parseFloat(settlement.settlement_amount?.toString() || '0');
    const totalGross = totalGrossWithDeliveryAndTip - totalDeliveryCharges - totalTipAmount;

    // Calculate breakdown for each order
    const orders = details.map((d) => {
      const order = d.order;
      if (!order) {
        return {
          rawPlatformCommission: 0,
          rawCommissionGst: 0,
          rawTcs: 0,
        };
      }

      const totalCustomerPayment = parseFloat(order.total_amount?.toString() || '0');
      const deliveryChargesInclusive = parseFloat(order.shipping_charge?.toString() || '0');
      const tipAmount = parseFloat(order.tip_amount?.toString() || '0');
      const productValue = totalCustomerPayment - deliveryChargesInclusive - tipAmount;

      const platformCommission = (productValue * commissionRate) / 100;
      const commissionGst = (platformCommission * 18) / 100;
      const tcs = (productValue * 1) / 100;

      return {
        rawPlatformCommission: platformCommission,
        rawCommissionGst: commissionGst,
        rawTcs: tcs,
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

    // Calculate other charges if there's a difference
    const calculatedNet = totalGross - roundedPlatformCommission - roundedCommissionGst - roundedTcs;
    const difference = Math.abs(calculatedNet - totalNetPayout);

    let otherCharges = 0;
    if (difference > 0.01) {
      otherCharges = totalGross - totalNetPayout - roundedPlatformCommission - roundedCommissionGst - roundedTcs;
      otherCharges = Math.round(otherCharges * 100) / 100;
    }

    // Sheet 1: Settlement Summary Breakup
    const breakupData: Array<{ key: string; value: string }> = [
      { key: 'Total Orders', value: String(orderCount) },
      { key: 'Order IDs', value: orderIds.join(', ') || '-' },
      { key: 'Total Gross Amount (Incl. Delivery & Tips)', value: totalGrossWithDeliveryAndTip.toFixed(2) },
      { key: 'Total Delivery Charges', value: totalDeliveryCharges.toFixed(2) },
      { key: 'Total Tips Amount', value: totalTipAmount.toFixed(2) },
      { key: 'Total Product Value (Excl. Delivery & Tips)', value: totalGross.toFixed(2) },
      { key: 'Platform Commission', value: roundedPlatformCommission.toFixed(2) },
      { key: 'Commission GST', value: roundedCommissionGst.toFixed(2) },
      { key: 'TCS', value: roundedTcs.toFixed(2) },
    ];

    if (Math.abs(otherCharges) > 0.01) {
      breakupData.push({ key: 'Other Taxes & Charges', value: otherCharges.toFixed(2) });
    }

    breakupData.push({ key: 'Net Settlement Amount', value: totalNetPayout.toFixed(2) });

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

      const totalCustomerPayment = parseFloat(order.total_amount?.toString() || '0');
      const deliveryChargesInclusive = parseFloat(order.shipping_charge?.toString() || '0');
      const tipAmount = parseFloat(order.tip_amount?.toString() || '0');
      const productValue = totalCustomerPayment - deliveryChargesInclusive - tipAmount;

      const platformCommission = (productValue * commissionRate) / 100;
      const commissionGst = (platformCommission * 18) / 100;
      const tcs = (productValue * 1) / 100;

      const totalDeductions = platformCommission + commissionGst + tcs;
      const netPayout = productValue - totalDeductions;

      // Round values to 2 decimal places
      const roundedGross = Math.round(productValue * 100) / 100;
      const roundedPlatformCommission = Math.round(platformCommission * 100) / 100;
      const roundedCommissionGst = Math.round(commissionGst * 100) / 100;
      const roundedTcs = Math.round(tcs * 100) / 100;
      const roundedCharges = Math.round(totalDeductions * 100) / 100;
      const roundedNet = Math.round(netPayout * 100) / 100;

      perOrderData.push({
        'Order ID': order.id,
        'Order Amount (Incl. Delivery & Tips)': totalCustomerPayment.toFixed(2),
        'Delivery Charges': deliveryChargesInclusive.toFixed(2),
        'Tips Amount': tipAmount.toFixed(2),
        'Product Value (Excl. Delivery & Tips)': roundedGross.toFixed(2),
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
        { wch: 25 }, // Order Amount (Incl. Delivery)
        { wch: 18 }, // Delivery Charges
        { wch: 28 }, // Product Value (Excl. Delivery)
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
      'Settlement ID': settlement.settlement_reference_id || `SN${String(settlement.id).padStart(3, '0')}`,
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
      { wch: 15 }, // Settlement ID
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
}
