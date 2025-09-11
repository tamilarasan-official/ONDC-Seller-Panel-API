import { Injectable, NotFoundException } from '@nestjs/common';
import { CreateSettlementDto } from './dto/create-settlement.dto';
import { UpdateSettlementDto } from './dto/update-settlement.dto';
import { InjectRepository } from '@nestjs/typeorm';
import { Settlement } from './entities/settlement.entity';
import { Brackets, DataSource, In, Repository } from 'typeorm';
import { Order } from 'src/orders/entities/order.entity';
import { Store } from 'src/stores/entities/store.entity';
import { ResponseDto } from 'src/shared/response.dto';
import { AuditLog } from 'src/audit-logs/entities/audit-log.entity';
import { Invoice } from 'src/invoices/entities/invoice.entity';
import { OrderSettlement } from './entities/order-settlement.entity';
import { InvoiceItem } from 'src/invoices/entities/invoice-item.entity';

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
      .setParameters({
        type: 'order',
        status: ['completed', 'cancelled'],
        invoiceType: 'invoice',
        badStatuses: ['rejected', 'return-delivered', 'liquidated'],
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
}
