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
          .andWhere('al.status IN (:...status)'),
        'completed_orders_log',
        'completed_orders_log.order_id = o.id'
      )
      .where('o.status IN (:...status)')

    const settledOrdersSubQuery = mainQB.subQuery()
      .select('1')
      .from('order_settlement', 'os')
      .where('os.orderId = o.id')
      .andWhere('os.settled_status = :settledStatus')
      .getQuery();
    console.log('settledOrdersSubQuery: ', settledOrdersSubQuery);

    // const settledOrders = await this.orderSettlementRepository
    //   .createQueryBuilder()
    //   .select('os.orderId')
    //   .from('order_settlement', 'os')
    //   .where('os.settled_status = :status', { status: 'settled' })
    //   .getRawMany();

    // // console.log('Already settled order IDs:', settledOrders.map(s => s.orderId));

    if (storeId) {
      mainQB.andWhere('o."storeId" = :storeId', { storeId });
    }

    const returnWindowSubQuery = mainQB.subQuery()
      .select('1')
      .from('order_item', 'oi_sub')
      .innerJoin('audit_log', 'al_sub', 'al_sub.order_id = oi_sub.order_id')
      .where('oi_sub.order_id = o.id')
      .andWhere('oi_sub.return_window IS NOT NULL')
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
      .andWhere('al_inv.type = :invoiceType')
      .andWhere('al_inv.status IN (:...badStatuses)')
      .andWhere(`al_inv.updated_at + (ii.return_window * interval '1 day') > NOW()`)
      .getQuery();

    mainQB
      .andWhere(`NOT EXISTS (${invoiceReturnWindowSubQuery})`)
      .andWhere(`NOT EXISTS (${returnWindowSubQuery})`)
      .andWhere(`NOT EXISTS (${invoiceStatusSubQuery})`)
      .andWhere(`NOT EXISTS (${settledOrdersSubQuery})`)
      .setParameters({
        type: 'order',
        status: ['completed', 'cancelled'],
        invoiceType: 'invoice',
        badStatuses: ['rejected', 'return-delivered', 'liquidated'],
        settledStatus: 'settled',
      });

    const orderRows: any[] = await mainQB
      .select([
        'o.id AS order_id',
        'o.status AS order_status',
        'o.total_amount AS total_amount',
        'o.payment_method AS payment_method',
        'o.created_at AS order_created_at',
        'o."storeId" AS store_id',
        'oi.total_price AS item_amount',
      ])
      .getRawMany();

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

    const orderAggregationMap = new Map<number, {
      source: string;
      order_id: number;
      amount: number;
      status: string;
      payment_method: string;
      created_at: Date;
      gross_amount: number;
    }>();

    for (const orderItem of orderRows) {
      const orderId = orderItem.order_id;
      const amount = parseFloat(orderItem.total_amount || '0');

      if (!orderAggregationMap.has(orderId)) {
        orderAggregationMap.set(orderId, {
          source: 'order',
          order_id: orderId,
          amount: 0,
          status: orderItem.order_status,
          payment_method: orderItem.payment_method,
          created_at: orderItem.order_created_at,
          gross_amount: 0,
        });
      }

      const entry = orderAggregationMap.get(orderId)!;
      entry.amount = amount
      if (orderItem.order_status === 'completed') {
        entry.gross_amount = amount;
      } else if (orderItem.order_status === 'cancelled') {
        entry.gross_amount = (orderItem.total_amount - amount) || 0;
      }
    }

    for (const invoiceItem of invoiceRows) {
      const orderId = invoiceItem.order_id;
      const invoiceAmount = parseFloat(invoiceItem.total_amount || '0');

      if (!orderAggregationMap.has(orderId)) {
        orderAggregationMap.set(orderId, {
          source: 'invoice',
          order_id: orderId,
          amount: 0,
          status: invoiceItem.status,
          payment_method: invoiceItem.payment_method,
          created_at: invoiceItem.created_at,
          gross_amount: 0,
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

    return new ResponseDto(
      true,
      'Settlement data fetched successfully',
      200,
      { settlements }
    );
  }

  async storeSettlementCreate(storeSettlementCreate: CreateStoreSettlementDto, user?: any) {
    const store = await this.storeRepository.findOneBy({ id: storeSettlementCreate.storeId });
    if (!store) {
      throw new NotFoundException(`Store with id ${storeSettlementCreate.storeId} not found`);
    }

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

    const orderSettlements = await this.orderSettlementRepository.find({
      where: { order: { id: In(orderIds) } },
      relations: ['order'],
    });

    if (orderSettlements.length !== orderIds.length) {
      const foundIds = orderSettlements.map((os) => os.order.id);
      const missingIds = orderIds.filter((id) => !foundIds.includes(id));
      throw new NotFoundException(`Order settlements not found for: ${missingIds.join(', ')}`);
    }

    const orderMap = new Map(orders.map((o) => [o.id, o]));
    const orderSettlementMap = new Map(orderSettlements.map((os) => [os.order.id, os]));

    let totalGross = 0;
    let totalNetPayout = 0;

    const details = storeSettlementCreate.details.map((d) => {
      const order = orderMap.get(d.orderId);
      const os = orderSettlementMap.get(d.orderId);

      if (!order || !os) {
        throw new NotFoundException(`Missing data for order ${d.orderId}`);
      }

      totalGross += Number(os.gross) || 0;
      totalNetPayout += Number(os.net_payout) || 0;

      return this.storeSettlementDetailRepository.create({
        settlement: { id: 0 } as any, // assign later
        order: { id: order.id } as any,
        settle_amount: Number(order.total_amount),
      });
    });

    const settlement = this.storeSettlementRepository.create({
      store,
      gross_amount: totalGross,
      settlement_amount: totalNetPayout,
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
      relations: ['details', 'store'],
    });

    if (!settlement) {
      throw new NotFoundException(`Settlement with id ${id} not found`);
    }

    const orderIds = dto.details?.map((d) => d.orderId) || [];

    if (!orderIds.length) {
      throw new BadRequestException('No order IDs provided in details');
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

    const orderSettlements = await this.orderSettlementRepository.find({
      where: { order: { id: In(orderIds) } },
      relations: ['order'],
    });

    if (orderSettlements.length !== orderIds.length) {
      const foundIds = orderSettlements.map((os) => os.order.id);
      const missingIds = orderIds.filter((id) => !foundIds.includes(id));
      throw new NotFoundException(`Order settlements not found for: ${missingIds.join(', ')}`);
    }

    const orderMap = new Map(orders.map((o) => [o.id, o]));
    const orderSettlementMap = new Map(orderSettlements.map((os) => [os.order.id, os]));

    let totalGross = 0;
    let totalNetPayout = 0;

    const newDetails = dto.details.map((d) => {
      const order = orderMap.get(d.orderId);
      const os = orderSettlementMap.get(d.orderId);

      if (!order || !os) {
        throw new NotFoundException(`Missing data for order ${d.orderId}`);
      }

      totalGross += Number(os.gross) || 0;
      totalNetPayout += Number(os.net_payout) || 0;

      return this.storeSettlementDetailRepository.create({
        settlement: { id } as any,
        order: { id: order.id } as any,
        settle_amount: Number(order.total_amount),
      });
    });

    await this.storeSettlementDetailRepository.save(newDetails);

    settlement.gross_amount = totalGross;
    settlement.settlement_amount = totalNetPayout;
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
      invoiced: ['disbursement_in_progress', 'failed'],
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

    await this.storeSettlementRepository.save(settlement);

    return {
      message: `Settlement #${id} status updated to '${dto.status}'`,
      settlement,
    };
  }

  async generateSettlementInvoice(id: number) {
    console.log('id: ', id);
    const settlement = await this.storeSettlementRepository.findOne({
      where: { id: id },
      relations: ['store', 'details', 'details.order'],
    });

    if (!settlement) throw new NotFoundException(`Settlement with id ${id} not found`);

    if (settlement.settlement_status !== 'invoiced')
      throw new NotFoundException(`Settlement ${id} cannot generate invoice because status is '${settlement.settlement_status}'`);

    const pdfPath = await this.generateInvoiceForSettlement(settlement);

    return pdfPath;
  }

  private async generateInvoiceForSettlement(settlement: StoreSettlement) {
    const invoiceNumber = `INV-${settlement.id}-${Date.now()}`;
    const invoiceDate = new Date().toLocaleDateString();

    const store = await this.storeRepository.findOne({
      where: { id: settlement.store.id },
      relations: ['address', 'kycDocument'],
    });

    if (!store) {
      throw new NotFoundException(`Store not found for settlement ID ${settlement.id}`);
    }

    const orderIds = settlement.details.map((d) => d.order.id);
    const orderSettlements = await this.orderSettlementRepository.find({
      where: { order: { id: In(orderIds) } },
      relations: ['order'],
    });

    const orders = settlement.details.map((d) => {
      const os = orderSettlements.find((o) => o.order.id === d.order.id);
      return {
        orderId: d.id,
        orderAmount: d.settle_amount,
        gross: os?.gross ?? 0,
        charges: os?.charges ?? 0,
        netPayout: os?.net_payout ?? 0,
        settledBy: os?.settled_by ?? '-',
        paymentType: os?.payment_type ?? '-',
      };
    });

    const totalGross = orders.reduce((sum, o) => sum + Number(o.gross), 0);
    const totalCharges = orders.reduce((sum, o) => sum + Number(o.charges), 0);
    const totalNetPayout = orders.reduce((sum, o) => sum + Number(o.netPayout), 0);

    const address = store.address;
    const kyc = store.kycDocument;

    const invoiceData: any = {
      invoiceNumber,
      invoiceDate,
      entity_name: store.name,
      trade_name: store.display_name,
      merchant_id: store.organization_code,
      restaurant_id: store.id,
      gstin: store.gst_no ?? '-',
      pan: kyc?.owner_pan_card ?? kyc?.pan_card ?? '-',
      cin: store.udhayam_id ?? '-',
      email: address?.email ?? '-',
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
      totalCharges: totalCharges.toFixed(2),
      settlementAmount: totalNetPayout.toFixed(2),
    };

    const pdf = new PdfService();
    const outputPath = path.resolve(process.cwd(), "output", `settlement-invoice-${settlement.id}.pdf`);
    await pdf.generatePdfFromTemplate("settlement-invoice", invoiceData, undefined, outputPath);

    return outputPath;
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
}
