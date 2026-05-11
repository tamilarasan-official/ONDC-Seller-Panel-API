import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import { CreateDashboardDto } from './dto/create-dashboard.dto';
import { Between, In, Repository, SelectQueryBuilder } from 'typeorm';
import { Store } from 'src/stores/entities/store.entity';
import { InjectRepository } from '@nestjs/typeorm';
import { Order } from 'src/orders/entities/order.entity';
import { Customer } from 'src/customers/entities/customer.entity';
import { Product } from 'src/products/entities/product.entity';
import { OrderItem } from 'src/orders/entities/order-item.entity';
import { Invoice } from 'src/invoices/entities/invoice.entity';
import { UserRole } from 'src/config/constants';
import { AuditLog } from 'src/audit-logs/entities/audit-log.entity';
import { Review } from 'src/reviews/entities/review.entity';

@Injectable()
export class DashboardService {
  constructor(
    @InjectRepository(Store)
    private storeRepository: Repository<Store>,
    @InjectRepository(Order)
    private orderRepository: Repository<Order>,
    @InjectRepository(Customer)
    private customerRepository: Repository<Customer>,
    @InjectRepository(Product)
    private productRepository: Repository<Product>,
    @InjectRepository(OrderItem)
    private orderItemRepository: Repository<OrderItem>,
    @InjectRepository(Invoice)
    private invoiceRepository: Repository<Invoice>,
    @InjectRepository(AuditLog)
    private auditLogRepository: Repository<AuditLog>,
    @InjectRepository(Review)
    private reviewRepository: Repository<Review>,
  ) { }

  /**
   * Secure helper method to get DATE_TRUNC SQL fragment without string interpolation
   * Uses whitelists to prevent SQL injection for column aliases and timezones
   * @param groupBy - The grouping period (day, week, month, year)
   * @param columnAlias - The column to apply DATE_TRUNC to (must be whitelisted)
   * @param timezone - Optional timezone (must be whitelisted, defaults to 'Asia/Kolkata')
   * @param useToChar - Whether to wrap in TO_CHAR for formatted output (defaults to false)
   * @returns Object with select, groupBy, and orderBy SQL fragments
   */
  private getSecureDateTruncFragments(
    groupBy: 'day' | 'week' | 'month' | 'year',
    columnAlias: string,
    timezone: string = 'Asia/Kolkata',
    useToChar: boolean = false
  ): { select: string; groupBy: string; orderBy: string } {
    // Whitelist for allowed column aliases to prevent SQL injection
    const allowedColumnAliases: Record<string, string> = {
      'o.created_at': 'o.created_at',
      'inv.created_at': 'inv.created_at',
      'order.created_at': 'order.created_at',
      'invoice.created_at': 'invoice.created_at'
    };

    // Whitelist for allowed timezones to prevent SQL injection
    const allowedTimezones: Record<string, string> = {
      'Asia/Kolkata': 'Asia/Kolkata',
      'UTC': 'UTC',
      'America/New_York': 'America/New_York',
      'Europe/London': 'Europe/London'
    };

    // Validate column alias against whitelist
    const safeColumnAlias = allowedColumnAliases[columnAlias];
    if (!safeColumnAlias) {
      throw new Error(`Invalid column alias: ${columnAlias}. Allowed values: ${Object.keys(allowedColumnAliases).join(', ')}`);
    }

    // Validate timezone against whitelist
    const safeTimezone = allowedTimezones[timezone];
    if (!safeTimezone) {
      throw new Error(`Invalid timezone: ${timezone}. Allowed values: ${Object.keys(allowedTimezones).join(', ')}`);
    }

    // Build SQL fragments using validated values
    const buildFragments = (period: string) => {
      const dateTruncExpr = useToChar
        ? `DATE_TRUNC('${period}', ${safeColumnAlias})`
        : `DATE_TRUNC('${period}', ${safeColumnAlias} AT TIME ZONE '${safeTimezone}')`;

      const selectExpr = useToChar
        ? `TO_CHAR(${dateTruncExpr}, 'YYYY-MM-DD') as period`
        : `${dateTruncExpr} AS date`;

      return {
        select: selectExpr,
        groupBy: dateTruncExpr,
        orderBy: dateTruncExpr
      };
    };

    switch (groupBy) {
      case 'day':
        return buildFragments('day');
      case 'week':
        return buildFragments('week');
      case 'month':
        return buildFragments('month');
      case 'year':
        return buildFragments('year');
      default:
        // Default to day for safety
        return buildFragments('day');
    }
  }

  async getSuperAdminOverview(
    startDate?: Date,
    endDate?: Date,
    groupBy: 'day' | 'week' | 'month' | 'year' = 'day',
    orgCode?: string,
  ): Promise<{
    dataset: {
      summary: {
        new_seller: number;
        total_sellers: number;
        total_orders: number;
        total_customers: number;
      };
      chart: {
        new_seller: { x: string; y: number }[];
        total_seller: { x: string; y: number }[];
        sales_record: { x: string; y: number }[];
        total_orders: { x: string; y: number }[];
      };
    };
  }> {
    const now = new Date();
    const start = startDate
      ? new Date(`${startDate.toISOString().split('T')[0]}T00:00:00Z`)
      : new Date(`${now.toISOString().split('T')[0]}T00:00:00Z`);
    const end = endDate
      ? new Date(`${endDate.toISOString().split('T')[0]}T23:59:59Z`)
      : new Date(`${now.toISOString().split('T')[0]}T23:59:59Z`);

    const [total_sellers, total_orders, total_customers, new_seller] =
      await Promise.all([

        this.storeRepository.count({
          where: { status: In(['active', 'inactive']), organization_code: orgCode },
        }),

        this.orderRepository
          .createQueryBuilder('order')
          .leftJoin('order.store', 'store')
          .where('store.organization_code = :orgCode', { orgCode })
          .getCount(),

        this.customerRepository.createQueryBuilder('customer')
          .select(['customer.name', 'customer.email', 'customer.phone'])
          .leftJoin('customer.orders', 'order')
          .leftJoin('order.store', 'store')
          .where('store.organization_code = :orgCode', { orgCode })
          .groupBy('customer.name')
          .addGroupBy('customer.phone')
          .addGroupBy('customer.email')
          .getRawMany().then(res => res.length),

        this.storeRepository.count({ where: { status: 'pending', organization_code: orgCode } }),
      ]);

    const formatDateKey = (date: Date, groupBy: string): string => {
      const ist = new Date(
        date.toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }),
      );
      const y = ist.getFullYear();
      const m = String(ist.getMonth() + 1).padStart(2, '0');
      const d = String(ist.getDate()).padStart(2, '0');

      switch (groupBy) {
        case 'day':
          return `${y}-${m}-${d}`;
        case 'week': {
          const day = ist.getDay();
          const diff = day === 0 ? -6 : 1 - day;
          ist.setDate(ist.getDate() + diff);
          return `${ist.getFullYear()}-${String(ist.getMonth() + 1).padStart(2, '0')}-${String(ist.getDate()).padStart(2, '0')}`;
        }
        case 'month':
          return `${y}-${m}`;
        case 'year':
          return `${y}`;
        default:
          return `${y}`;
      }
    };

    const generateDateList = (
      start: Date,
      end: Date,
      groupBy: string,
    ): string[] => {
      const dates: string[] = [];
      const current = new Date(start);

      while (current <= end) {
        dates.push(formatDateKey(current, groupBy));
        switch (groupBy) {
          case 'day':
            current.setDate(current.getDate() + 1);
            break;
          case 'week':
            current.setDate(current.getDate() + 7);
            break;
          case 'month':
            current.setMonth(current.getMonth() + 1);
            break;
          case 'year':
            current.setFullYear(current.getFullYear() + 1);
            break;
        }
      }

      return dates;
    };

    const getDateRangeForKey = (key: string, groupBy: string): [Date, Date] => {
      if (groupBy === 'day') {
        return [new Date(`${key}T00:00:00Z`), new Date(`${key}T23:59:59Z`)];
      }

      if (groupBy === 'week') {
        const start = new Date(`${key}T00:00:00Z`);
        const end = new Date(start);
        end.setDate(end.getDate() + 6);
        end.setHours(23, 59, 59, 999);
        return [start, end];
      }

      if (groupBy === 'month') {
        const [year, month] = key.split('-').map(Number);
        const start = new Date(Date.UTC(year, month - 1, 1, 0, 0, 0));
        const end = new Date(Date.UTC(year, month, 0, 23, 59, 59, 999));
        return [start, end];
      }

      if (groupBy === 'year') {
        const year = parseInt(key, 10);
        const start = new Date(Date.UTC(year, 0, 1, 0, 0, 0));
        const end = new Date(Date.UTC(year, 11, 31, 23, 59, 59, 999));
        return [start, end];
      }

      return [new Date(), new Date()];
    };

    const dateList = generateDateList(start, end, groupBy);
    const newSellerCounts: number[] = [];
    const totalSellerCounts: number[] = [];
    const orderCounts: number[] = [];
    const salesCounts: number[] = [];

    for (const key of dateList) {
      const [rangeStart, rangeEnd] = getDateRangeForKey(key, groupBy);

      const [newCount, totalCount, orderCount, salesRaw] = await Promise.all([
        this.storeRepository.count({
          where: {
            organization_code: orgCode,
            status: 'pending',
            created_at: Between(rangeStart, rangeEnd),
          },
        }),
        this.storeRepository.count({
          where: {
            organization_code: orgCode,
            status: In(['active', 'inactive']),
            created_at: Between(rangeStart, rangeEnd),
          },
        }),
        this.orderRepository
          .createQueryBuilder('order')
          .leftJoin('order.store', 'store')
          .where('store.organization_code = :orgCode', { orgCode })
          .andWhere('order.created_at BETWEEN :rangeStart AND :rangeEnd', {
            rangeStart,
            rangeEnd,
          })
          .getCount(),

        this.orderRepository
          .createQueryBuilder('order')
          .select('SUM(order.total_amount)', 'sum')
          .leftJoin('order.store', 'store')
          .where('store.organization_code = :orgCode', { orgCode })
          .andWhere('order.created_at BETWEEN :start AND :end', {
            start: rangeStart,
            end: rangeEnd,
          })
          .getRawOne(),
      ]);

      newSellerCounts.push(newCount);
      totalSellerCounts.push(totalCount);
      orderCounts.push(orderCount);
      salesCounts.push(Number(salesRaw?.sum || 0));
    }

    const formatXY = (
      counts: number[],
      dates: string[],
    ): { x: string; y: number }[] => counts.map((y, i) => ({ x: dates[i], y }));

    return {
      dataset: {
        summary: {
          new_seller,
          total_sellers,
          total_orders,
          total_customers,
        },
        chart: {
          new_seller: formatXY(newSellerCounts, dateList),
          total_seller: formatXY(totalSellerCounts, dateList),
          sales_record: formatXY(salesCounts, dateList),
          total_orders: formatXY(orderCounts, dateList),
        },
      },
    };
  }

  async getSellerOverview(
    user: any,
    dateRange?: { start?: Date; end?: Date },
    groupBy: 'day' | 'week' | 'month' | 'year' = 'day',
  ): Promise<any> {
    const storeId: string[] = user.stores.map((s: any) => s.id ?? s);

    // let start: Date | undefined = dateRange?.start ? new Date(dateRange.start) : undefined;
    // let end: Date | undefined = dateRange?.end ? new Date(dateRange.end) : undefined;
    const nowDate = new Date();

    const start = dateRange?.start
      ? new Date(`${dateRange?.start.toISOString().split('T')[0]}T00:00:00Z`)
      : new Date(`${nowDate.toISOString().split('T')[0]}T00:00:00Z`);
    const end = dateRange?.end
      ? new Date(`${dateRange?.end.toISOString().split('T')[0]}T23:59:59Z`)
      : new Date(`${nowDate.toISOString().split('T')[0]}T23:59:59Z`);

    const generateDateList = (
      start: Date,
      end: Date,
      groupBy: string,
    ): string[] => {
      const dates: string[] = [];
      const current = new Date(start);
      while (current <= end) {
        if (groupBy === 'day') {
          dates.push(formatDateKey(current));
          current.setDate(current.getDate() + 1);
        } else if (groupBy === 'week') {
          dates.push(formatDateKey(current));
          current.setDate(current.getDate() + 7);
        } else if (groupBy === 'month') {
          dates.push(formatDateKey(current));
          current.setMonth(current.getMonth() + 1);
        } else if (groupBy === 'year') {
          dates.push(formatDateKey(current));
          current.setFullYear(current.getFullYear() + 1);
        }
      }
      return dates;
    };

    const formatDateKey = (d: Date) => {
      const ist = new Date(
        d.toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }),
      );
      if (groupBy === 'day') {
        return `${ist.getFullYear()}-${String(ist.getMonth() + 1).padStart(2, '0')}-${String(ist.getDate()).padStart(2, '0')}`;
      } else if (groupBy === 'week') {
        const day = ist.getDay();
        const diff = day === 0 ? -6 : 1 - day;
        ist.setDate(ist.getDate() + diff);
        return `${ist.getFullYear()}-${String(ist.getMonth() + 1).padStart(2, '0')}-${String(ist.getDate()).padStart(2, '0')}`;
      } else if (groupBy === 'month') {
        return `${ist.getFullYear()}-${String(ist.getMonth() + 1).padStart(2, '0')}`;
      } else {
        return `${ist.getFullYear()}`;
      }
    };

    const dateList = start && end ? generateDateList(start, end, groupBy) : [];

    const applyDateRange = (query: any, alias = 'created_at') => {
      if (start && end) {
        query.andWhere(`${alias} BETWEEN :start AND :end`, { start, end });
      }
      return query;
    };

    const sku_count = await this.productRepository.count({
      where: { store: { id: In(storeId) } },
    });

    const totalOrdersRaw = await applyDateRange(
      this.storeRepository
        .createQueryBuilder('store')
        .leftJoin('store.orders', 'o')
        .where('store.id IN (:...id)', { id: storeId }),
      'o.created_at',
    )
      .select('COUNT(o.id)', 'totalOrders')
      .getRawOne();

    const totalCustomersRaw = await applyDateRange(
      this.storeRepository
        .createQueryBuilder('store')
        .leftJoin('store.orders', 'o')
        .leftJoin('o.customer', 'c')
        .where('store.id IN (:...id)', { id: storeId }),
      'o.created_at',
    )
      .select('COUNT(DISTINCT c.id)', 'totalCustomers')
      .getRawOne();

    const totalSalesRaw = await applyDateRange(
      this.storeRepository
        .createQueryBuilder('store')
        .leftJoin('store.orders', 'o')
        .where('store.id IN (:...id)', { id: storeId }),
      'o.created_at',
    )
      .select('SUM(o.total_amount)', 'totalSales')
      .getRawOne();

    const total_orders = Number(totalOrdersRaw?.totalOrders || 0);
    const total_customers = Number(totalCustomersRaw?.totalCustomers || 0);
    const total_sales_value = Number(totalSalesRaw?.totalSales || 0);

    let sales_over_time: { x: string; y: number }[] = [];
    if (start && end) {
      const dateTruncFragments = this.getSecureDateTruncFragments(groupBy, 'o.created_at');

      const salesOverTimeRaw = await applyDateRange(
        this.storeRepository
          .createQueryBuilder('store')
          .leftJoin('store.orders', 'o')
          .where('store.id IN (:...id)', { id: storeId }),
        'o.created_at',
      )
        .select(dateTruncFragments.select)
        .addSelect('SUM(o.total_amount)', 'total')
        .groupBy(dateTruncFragments.groupBy)
        .orderBy(dateTruncFragments.orderBy, 'ASC')
        .getRawMany();

      const salesMap = new Map<string, number>();
      salesOverTimeRaw.forEach((r: any) => {
        const dateKey = formatDateKey(new Date(r.date));
        salesMap.set(dateKey, Number(r.total));
      });

      sales_over_time = dateList.map((d) => ({
        x: d,
        y: salesMap.get(d) || 0,
      }));
    }

    const sales_category_list = { new: 0, completed: 0, in_progress: 0 };

    const now = new Date();
    const todayStart = new Date(
      new Date(
        now.toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }),
      ).setHours(0, 0, 0, 0),
    );
    const todayEnd = new Date(
      new Date(
        now.toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }),
      ).setHours(23, 59, 59, 999),
    );

    const orderStatusTodayRaw = await this.orderRepository
      .createQueryBuilder('o')
      .where('o.storeId IN (:...id)', { id: storeId })
      .andWhere('o.created_at BETWEEN :start AND :end', {
        start: todayStart,
        end: todayEnd,
      })
      .select('o.status', 'status')
      .addSelect('COUNT(o.id)', 'count')
      .groupBy('o.status')
      .getRawMany();

    orderStatusTodayRaw.forEach(({ status, count }) => {
      const lowerStatus = status.toLowerCase();
      if (lowerStatus === 'pending') sales_category_list.new += Number(count);
      else if (
        lowerStatus !== 'completed' &&
        lowerStatus !== 'pending' &&
        lowerStatus !== 'cancelled'
      )
        sales_category_list.in_progress += Number(count);
      else if (lowerStatus === 'completed')
        sales_category_list.completed += Number(count);
    });

    let order_status_list: {
      type: string;
      data: { x: string; y: number }[];
    }[] = [];

    if (start && end) {
      const dateTruncFragments = this.getSecureDateTruncFragments(groupBy, 'inv.created_at');

      const invoiceRaw = await applyDateRange(
        this.invoiceRepository
          .createQueryBuilder('inv')
          .leftJoin('inv.order', 'o')
          .where('o.storeId IN (:...id)', { id: storeId }),
        'inv.created_at',
      )
        .select(dateTruncFragments.select)
        .addSelect('inv.type', 'type')
        .addSelect('COUNT(inv.id)', 'count')
        .groupBy(dateTruncFragments.groupBy)
        .addGroupBy('inv.type')
        .orderBy(dateTruncFragments.orderBy, 'ASC')
        .getRawMany();

      const completedInvoiceRaw = await applyDateRange(
        this.invoiceRepository
          .createQueryBuilder('inv')
          .leftJoin('inv.order', 'o')
          .where('o.storeId IN (:...id)', { id: storeId })
          .andWhere('inv.status = :status', { status: 'delivered' }),
        'inv.created_at',
      )
        .select(dateTruncFragments.select)
        .addSelect('COUNT(inv.id)', 'count')
        .groupBy(dateTruncFragments.groupBy)
        .orderBy(dateTruncFragments.orderBy, 'ASC')
        .getRawMany();

      const statusMap = new Map<string, Map<string, number>>();

      invoiceRaw.forEach((r: any) => {
        const dateStr = formatDateKey(new Date(r.date));
        const type = (r.type ?? 'delivered').toLowerCase();
        if (!statusMap.has(type)) statusMap.set(type, new Map());
        statusMap.get(type)!.set(dateStr, Number(r.count));
      });

      completedInvoiceRaw.forEach((r: any) => {
        const dateStr = formatDateKey(new Date(r.date));
        const type = 'delivered';
        if (!statusMap.has(type)) statusMap.set(type, new Map());
        statusMap.get(type)!.set(dateStr, Number(r.count));
      });

      order_status_list = Array.from(statusMap.entries()).map(
        ([type, map]) => ({
          type,
          data: dateList.map((d) => ({ x: d, y: map.get(d) || 0 })),
        }),
      );
    }

    const bestSellingRaw = await this.orderItemRepository
      .createQueryBuilder('oi')
      .leftJoin('oi.product', 'p')
      .leftJoin('oi.order', 'o')
      .where('p.storeId IN (:...id)', { id: storeId })
      .andWhere(
        start && end ? 'o.created_at BETWEEN :start AND :end' : 'TRUE',
        { start, end },
      )
      .select('p.id', 'productId')
      .addSelect('oi.product_name', 'productName')
      .addSelect(
        'SUM(oi.quantity - oi.cancelled_quantity - oi.returned_quantity)',
        'quantitySold',
      )
      .groupBy('p.id')
      .addGroupBy('oi.product_name')
      .orderBy('"quantitySold"', 'DESC')
      .limit(10)
      .getRawMany();

    const best_selling_products = bestSellingRaw.map((r, i) => ({
      id: i,
      value: Number(r.quantitySold),
      label: r.productName,
    }));

    return {
      sku_count,
      total_orders,
      total_customers,
      total_sales_value,
      sales_over_time,
      sales_category_list,
      order_status_list,
      best_selling_products,
    };
  }

  async getDashboardOverview(
    user: any,
    params: CreateDashboardDto,
    orgCode: string,
  ): Promise<any> {
    const { start, end, groupBy } = params;

    const roleIds = user.roles.map((role) =>
      typeof role === 'number' ? role : role.id,
    );

    const isSuperAdmin =
      roleIds.includes(UserRole.SuperAdmin) ||
      roleIds.includes(UserRole.SuperUser);
    const isSeller =
      roleIds.includes(UserRole.StoreAdmin) ||
      roleIds.includes(UserRole.StoreUser);

    const startDate =
      start && !isNaN(Date.parse(start)) ? new Date(start) : undefined;
    const endDate = end && !isNaN(Date.parse(end)) ? new Date(end) : undefined;

    if (isSuperAdmin) {
      return this.getSuperAdminOverview(startDate, endDate, groupBy, orgCode);
    }

    if (isSeller) {
      if (!user.stores?.length) {
        throw new ForbiddenException('Seller does not belong to any store');
      }
      const dateRange =
        startDate && endDate ? { start: startDate, end: endDate } : undefined;
      return this.getSellerOverview(user, dateRange, groupBy);
    }

    throw new ForbiddenException('User does not have access to dashboard data');
  }

  async getOrderDashboardStats(
    storeId: number,
    orgCode: string,
    fromDate?: Date,
    toDate?: Date,
    groupBy: 'day' | 'week' | 'month' | 'time' = 'day',
  ): Promise<any> {

    const qb = this.orderRepository
      .createQueryBuilder('o')
      .leftJoin('o.store', 'store')
      .andWhere('o.storeId = :storeId AND store.organization_code = :orgCode', { storeId, orgCode });

    if (fromDate && toDate) {
      // Use the dates as provided by controller (already timezone-adjusted)
      qb.andWhere('o.created_at BETWEEN :from AND :to', {
        from: fromDate,
        to: toDate,
      });
    }

    const totals = await qb
      .clone()
      .select([
        `COUNT(o.id) as total_orders`,
        `COUNT(CASE WHEN o.status = 'pending' THEN 1 END) as total_pending_orders`,
        `COUNT(CASE WHEN o.status = 'completed' THEN 1 END) as total_completed_orders`,
        `COUNT(CASE WHEN o.status = 'cancelled' THEN 1 END) as total_cancelled_orders`,
        // Revenue excludes tip as it goes to delivery riders
        `SUM(o.total_amount - COALESCE(o.tip_amount, 0)) as revenue`,
        `AVG(o.total_amount - COALESCE(o.tip_amount, 0)) as average_order_value`,
        // Track tips separately
        `COALESCE(SUM(o.tip_amount), 0) as total_tips`,
      ])
      .getRawOne();

    const productQB = this.productRepository
      .createQueryBuilder('p')
      .leftJoin('p.store', 'store')
      .where('p.storeId = :storeId AND store.organization_code = :orgCode', { storeId, orgCode });

    const productTotals = await productQB
      .select([
        `COUNT(p.id) as total_products`,
        `COUNT(CASE WHEN p.status = true THEN 1 END) as active_products`,
        `COUNT(CASE WHEN p.status = false THEN 1 END) as inactive_products`,
      ])
      .getRawOne();

    const orderedProductsQb = this.orderRepository
      .createQueryBuilder('o')
      .leftJoin('o.order_items', 'oi')
      .leftJoin('o.store', 'store')
      .where('o.storeId = :storeId AND store.organization_code = :orgCode', { storeId, orgCode })
      .andWhere('o.status = :status', { status: 'completed' });

    if (fromDate && toDate) {
      orderedProductsQb.andWhere('o.created_at BETWEEN :from AND :to', {
        from: fromDate,
        to: toDate,
      });
    }

    const orderedProducts = await orderedProductsQb
      .select('COUNT(DISTINCT oi.product_id)', 'ordered_products')
      .getRawOne();

    let order_trend: { x: string; y?: string; value: number }[] = [];
    let revenue_trend: { x: string; y?: string; value: number }[] = [];

    if (groupBy === 'time') {
      const from = fromDate || new Date();
      const to = toDate || new Date();

      const slots: string[] = [];
      for (let hour = 0; hour < 24; hour++) {
        const start = hour.toString().padStart(2, '0');
        const end = (hour + 1).toString().padStart(2, '0');
        slots.push(`${start}:00-${end}:00`);
      }

      const hourCase = `
    CASE
      ${slots
          .map(slot => {
            const [start] = slot.split(':');
            return `WHEN EXTRACT(HOUR FROM o.created_at) = ${start} THEN '${slot}'`;
          })
          .join(' ')}
      ELSE '23:00-00:00'
    END
  `;

      const orderRows = await this.orderRepository
        .createQueryBuilder('o')
        .leftJoin('o.order_items', 'oi')
        .leftJoin('o.store', 'store')
        .select([`${hourCase} as slot`, `SUM(oi.quantity) as total_quantity`])
        .where('o.storeId = :storeId AND store.organization_code = :orgCode', { storeId, orgCode })
        .andWhere('o.created_at BETWEEN :from AND :to', { from, to })
        .andWhere('o.status = :status', { status: 'completed' })
        .groupBy('slot')
        .orderBy('slot', 'ASC')
        .getRawMany();

      const revenueRows = await this.orderRepository
        .createQueryBuilder('o')
        .leftJoin('o.store', 'store')
        // Revenue excludes tip as it goes to delivery riders
        .select([`${hourCase} as slot`, `SUM(o.total_amount - COALESCE(o.tip_amount, 0)) as total_revenue`])
        .where('o.storeId = :storeId AND store.organization_code = :orgCode', { storeId, orgCode })
        .andWhere('o.created_at BETWEEN :from AND :to', { from, to })
        .andWhere('o.status = :status', { status: 'completed' })
        .groupBy('slot')
        .orderBy('slot', 'ASC')
        .getRawMany();

      const orderMap = new Map(orderRows.map(r => [r.slot, Number(r.total_quantity ?? 0)]));
      const revenueMap = new Map(revenueRows.map(r => [r.slot, Number(r.total_revenue ?? 0)]));

      order_trend = slots
        .filter(slot => (orderMap.get(slot) ?? 0) > 0)
        .map(slot => ({
          x: slot,
          value: orderMap.get(slot) ?? 0,
        }));

      revenue_trend = slots
        .filter(slot => (revenueMap.get(slot) ?? 0) > 0)
        .map(slot => ({
          x: slot,
          value: revenueMap.get(slot) ?? 0,
        }));
    } else {
      const dateTruncFragments = this.getSecureDateTruncFragments(groupBy, 'o.created_at', 'Asia/Kolkata', true);

      order_trend = await qb
        .clone()
        .select([
          dateTruncFragments.select,
          `COUNT(o.id) as total_orders`,
        ])
        .groupBy(dateTruncFragments.groupBy)
        .orderBy(dateTruncFragments.orderBy, 'ASC')
        .getRawMany()
        .then(rows => rows.map(r => ({ x: r.period, value: Number(r.total_orders) })));

      revenue_trend = await qb
        .clone()
        .select([
          dateTruncFragments.select,
          // Revenue excludes tip as it goes to delivery riders
          `SUM(o.total_amount - COALESCE(o.tip_amount, 0)) as revenue`,
        ])
        .groupBy(dateTruncFragments.groupBy)
        .orderBy(dateTruncFragments.orderBy, 'ASC')
        .getRawMany()
        .then(rows => rows.map(r => ({ x: r.period, value: Number(r.revenue ?? 0) })));
    }

    let topSellingQuery = this.orderRepository
      .createQueryBuilder('o')
      .leftJoin('o.order_items', 'oi')
      .innerJoin(Product, 'product', 'product.id = oi.product_id')
      .leftJoin('o.store', 'store')
      .select([
        'product.id as product_id',
        'product.name as product_name',
        'SUM(oi.quantity) as total_quantity_sold',
        'SUM(oi.price * oi.quantity) as total_revenue',
      ])
      .where('o.storeId = :storeId AND store.organization_code = :orgCode', { storeId, orgCode })
      .andWhere('o.status = :status', { status: 'completed' })
      .andWhere('oi.product_name = product.name');

    // Apply date range filtering if provided
    if (fromDate && toDate) {
      topSellingQuery = topSellingQuery.andWhere('o.created_at BETWEEN :from AND :to', {
        from: fromDate,
        to: toDate,
      });
    }

    const topSellingItems = await topSellingQuery
      .groupBy('product.id, product.name')
      .orderBy('SUM(oi.quantity)', 'DESC')
      .limit(5)
      .getRawMany();

    return {
      totals: {
        total_orders: Number(totals.total_orders),
        total_pending_orders: Number(totals.total_pending_orders),
        total_completed_orders: Number(totals.total_completed_orders),
        total_cancelled_orders: Number(totals.total_cancelled_orders),
        revenue: Number(totals.revenue ?? 0),
        average_order_value: Number(totals.average_order_value ?? 0),
        total_tips: Number(totals.total_tips ?? 0), // Tips go to delivery riders
      },
      product_totals: {
        total_products: Number(productTotals.total_products ?? 0),
        active_products: Number(productTotals.active_products ?? 0),
        inactive_products: Number(productTotals.inactive_products ?? 0),
        ordered_products: Number(orderedProducts?.ordered_products ?? 0),
      },
      order_trend,
      revenue_trend,
      topSellingItems,
    };
  }

  /**
   * Resolves [start, end] for dashboard filters. Uses server-local calendar boundaries
   * except `selection`, which uses IST-aligned dates from the controller.
   *
   * `last_7_days` / `last_30_days`: inclusive calendar days ending today (local):
   * 7 = today minus 6 through today; 30 = today minus 29 through today.
   *
   * `selection`: `filter.from` / `filter.to` are built in the controller as IST calendar-day
   * bounds encoded as UTC instants. Do not call `setHours` here — that would re-interpret those
   * instants in the server local timezone and skew order counts vs the displayed IST range.
   */
  async getDateRange(filter: { type: string; from?: Date; to?: Date }) {
    const now = new Date();
    let start: Date;
    let end: Date;

    switch (filter.type) {
      case 'today':
      default:
        start = new Date(now.setHours(0, 0, 0, 0));
        end = new Date(now.setHours(23, 59, 59, 999));
        break;

      case 'this_week':
        const weekStart = new Date(now);
        weekStart.setDate(now.getDate() - now.getDay()); // Sunday
        start = new Date(weekStart.setHours(0, 0, 0, 0));
        const weekEnd = new Date(start);
        weekEnd.setDate(start.getDate() + 7);
        end = new Date(weekEnd.setHours(23, 59, 59, 999));
        break;

      case 'this_month':
        start = new Date(now.getFullYear(), now.getMonth(), 1);
        end = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
        break;

      case 'last_7_days': {
        const anchor = new Date();
        end = new Date(
          anchor.getFullYear(),
          anchor.getMonth(),
          anchor.getDate(),
          23,
          59,
          59,
          999,
        );
        start = new Date(
          anchor.getFullYear(),
          anchor.getMonth(),
          anchor.getDate() - 6,
          0,
          0,
          0,
          0,
        );
        break;
      }

      case 'last_30_days': {
        const anchor = new Date();
        end = new Date(
          anchor.getFullYear(),
          anchor.getMonth(),
          anchor.getDate(),
          23,
          59,
          59,
          999,
        );
        start = new Date(
          anchor.getFullYear(),
          anchor.getMonth(),
          anchor.getDate() - 29,
          0,
          0,
          0,
          0,
        );
        break;
      }

      case 'selection': {
        if (
          !filter.from ||
          !filter.to ||
          Number.isNaN(filter.from.getTime()) ||
          Number.isNaN(filter.to.getTime())
        ) {
          throw new BadRequestException(
            'selection filter requires valid from_date and to_date query parameters',
          );
        }
        if (filter.from > filter.to) {
          throw new BadRequestException('from_date cannot be later than to_date');
        }
        start = new Date(filter.from.getTime());
        end = new Date(filter.to.getTime());
        break;
      }
    }

    return { start, end };
  }

  private getPreviousRange(currentStart: Date, currentEnd: Date): { start: Date; end: Date } {
    const durationMs = currentEnd.getTime() - currentStart.getTime() + 1;
    const prevEnd = new Date(currentStart.getTime() - 1);
    const prevStart = new Date(prevEnd.getTime() - durationMs + 1);
    return { start: prevStart, end: prevEnd };
  }

  private calculateChange(current: number, previous: number): number | null {
    if (!previous || previous === 0) {
      if (!current || current === 0) {
        return 0;
      }
      // Treat any jump from 0 to a positive value as 100% increase
      return 100;
    }
    return ((current - previous) / previous) * 100;
  }

  /** Calendar YYYY-MM-DD in Asia/Kolkata for this instant (do not shift then read UTC — that mis-labels IST day edges). */
  private toIstDateString(date: Date | null | undefined): string | null {
    if (!date) return null;
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date);
    const year = parts.find((p) => p.type === 'year')?.value;
    const month = parts.find((p) => p.type === 'month')?.value;
    const day = parts.find((p) => p.type === 'day')?.value;
    if (!year || !month || !day) return null;
    return `${year}-${month}-${day}`;
  }

  private static readonly ISO_CALENDAR_DAY = /^\d{4}-\d{2}-\d{2}$/;

  /**
   * Response `filter.from` / `filter.to`: for `selection`, echo validated query dates so labels
   * always match what the client sent; presets still use IST calendar labels from [start,end].
   */
  private buildDashboardFilterInfo(
    filter: { type: string; from_date?: string; to_date?: string },
    start: Date,
    end: Date,
  ): { type: string; from: string | null; to: string | null } {
    if (
      filter.type === 'selection' &&
      filter.from_date &&
      filter.to_date &&
      DashboardService.ISO_CALENDAR_DAY.test(filter.from_date) &&
      DashboardService.ISO_CALENDAR_DAY.test(filter.to_date)
    ) {
      return {
        type: filter.type,
        from: filter.from_date,
        to: filter.to_date,
      };
    }
    return {
      type: filter.type,
      from: this.toIstDateString(start),
      to: this.toIstDateString(end),
    };
  }

  /** Dedupe / validate positive integer store ids for overall KPI scoping. */
  private normalizeStoreIds(storeIds?: number[]): number[] {
    if (!storeIds?.length) return [];
    return [
      ...new Set(
        storeIds
          .map((id) => Number(id))
          .filter((id) => Number.isInteger(id) && id > 0),
      ),
    ];
  }

  /** When set, restrict order-based KPI queries to these stores (must match org + access). */
  private scopeOrderStoreIds(
    qb: SelectQueryBuilder<Order>,
    scopedStoreIds: number[],
    orderAlias = 'o',
  ): SelectQueryBuilder<Order> {
    if (scopedStoreIds.length) {
      qb.andWhere(`${orderAlias}.storeId IN (:...scopedStoreIds)`, {
        scopedStoreIds,
      });
    }
    return qb;
  }

  /**
   * Customer order metrics (`customer_repeat_metrics`) for orders with `created_at` in [start, end].
   * Uses only this window plus lifetime first-order-in-scope for the "new" label — not MoM / previous-range KPIs.
   *
   * **Scope (cohort)** — all joins filter `store.organization_code = orgCode`, and optionally
   * `order.storeId IN storeScopeIds`. Empty `storeScopeIds` = every store in the org (used for super overall KPI).
   * Store roles pass their assigned store id list so metrics are over that store group only.
   *
   * **Who is in the set**
   * - Only customers with at least one in-window order appear. No orders in [start, end] → not counted anywhere.
   *
   * **Classification (per customer: new, returning, or neither — mutually exclusive)**
   *
   * | Condition in [start, end] | First-ever order in scope (`MIN(created_at)` over all in-scope history) | Bucket |
   * |---------------------------|---------------------------------------------------------------------------|--------|
   * | 0 orders | — | (excluded from `total_customers_in_period`) |
   * | ≥ 2 orders | any | **returning_customers** — repeat purchases inside the window (same or different day/store within scope). |
   * | exactly 1 order | `>= :start` (no prior in-scope order before the window start) | **new_customers** — first-time buyer for this org/store cohort, with that first order landing in the window. |
   * | exactly 1 order | `< :start` (had orders before the window) | **neither** — one visit this period only; not "new", not "returning" under the rules below. |
   *
   * **repeat_rate_percentage** = `returning_customers / NULLIF(total_customers_in_period, 0) * 100`
   * (share of in-window active customers who placed 2+ orders in the window).
   *
   * **Out of scope by design:** prior-period volume, loyalty outside the window, or single-order-in-window
   * with pre-window history (the neither case) are not folded into new/returning.
   */
  private async computeCustomerRepeatMetrics(
    orgCode: string,
    start: Date,
    end: Date,
    storeScopeIds: number[],
  ): Promise<{
    total_customers_in_period: number;
    new_customers: number;
    returning_customers: number;
    repeat_rate_percentage: number;
  }> {
    const customerFirstOrderInScopeSubQb = this.scopeOrderStoreIds(
      this.orderRepository
        .createQueryBuilder('o_hist')
        .innerJoin('o_hist.store', 's_hist')
        .where('s_hist.organization_code = :orgCode', { orgCode })
        .andWhere('o_hist.customerId = c.id'),
      storeScopeIds,
      'o_hist',
    ).select('MIN(o_hist.created_at)', 'first_order_at_in_scope');

    const customerMetricsBaseQb = this.scopeOrderStoreIds(
      this.orderRepository
        .createQueryBuilder('o')
        .innerJoin('o.customer', 'c')
        .innerJoin('o.store', 's')
        .where('s.organization_code = :orgCode', { orgCode })
        .andWhere('o.created_at BETWEEN :start AND :end', { start, end }),
      storeScopeIds,
    )
      .select('c.id', 'customer_id')
      .addSelect('COUNT(o.id)', 'orders_in_period')
      .addSelect(
        `(${customerFirstOrderInScopeSubQb.getQuery()})`,
        'first_order_at_in_scope',
      )
      .groupBy('c.id');

    customerMetricsBaseQb.setParameters({
      ...customerFirstOrderInScopeSubQb.getParameters(),
      ...customerMetricsBaseQb.getParameters(),
    });

    const customerMetricsRaw = await this.orderRepository.manager
      .createQueryBuilder()
      .select(
        'COUNT(CASE WHEN metrics.orders_in_period::int >= 2 THEN 1 END)',
        'returning_customers',
      )
      .addSelect(
        'COUNT(CASE WHEN metrics.orders_in_period::int = 1 AND metrics.first_order_at_in_scope >= :start THEN 1 END)',
        'new_customers',
      )
      .addSelect('COUNT(metrics.customer_id)', 'total_customers_in_period')
      .addSelect(
        'COALESCE(ROUND(100.0 * COUNT(CASE WHEN metrics.orders_in_period::int >= 2 THEN 1 END) / NULLIF(COUNT(metrics.customer_id), 0), 2), 0)',
        'repeat_rate_percentage',
      )
      .from(`(${customerMetricsBaseQb.getQuery()})`, 'metrics')
      .setParameters({
        ...customerMetricsBaseQb.getParameters(),
        start,
      })
      .getRawOne();

    return {
      total_customers_in_period: Number(
        customerMetricsRaw?.total_customers_in_period ?? 0,
      ),
      new_customers: Number(customerMetricsRaw?.new_customers ?? 0),
      returning_customers: Number(
        customerMetricsRaw?.returning_customers ?? 0,
      ),
      repeat_rate_percentage: Number(
        customerMetricsRaw?.repeat_rate_percentage ?? 0,
      ),
    };
  }

  /**
   * Store-level review stars in [start, end]: count, mean rating, and 1–5 histogram.
   * Only `status = 'visible'` rows. Joins `store` for `organization_code` and optional store id list.
   * Empty `storeScopeIds` = all stores in the org (same idea as super-scoped customer repeat metrics).
   */
  private async computeReviewRatingSummary(
    orgCode: string,
    start: Date,
    end: Date,
    storeScopeIds: number[],
  ): Promise<{
    review_count: number;
    avg_rating: number | null;
    rating_histogram: Record<'1' | '2' | '3' | '4' | '5', number>;
  }> {
    const qb = this.reviewRepository
      .createQueryBuilder('r')
      .innerJoin(Store, 'store', 'store.id = r.store_id')
      .where('store.organization_code = :orgCode', { orgCode })
      .andWhere('r.created_at BETWEEN :start AND :end', { start, end })
      .andWhere('r.status = :reviewStatus', { reviewStatus: 'visible' });

    if (storeScopeIds.length) {
      qb.andWhere('r.store_id IN (:...reviewStoreScopeIds)', {
        reviewStoreScopeIds: storeScopeIds,
      });
    }

    const raw = await qb
      .select('COUNT(r.id)', 'review_count')
      .addSelect('ROUND(AVG(r.rating)::numeric, 2)', 'avg_rating')
      .addSelect(
        'COALESCE(SUM(CASE WHEN r.rating = 1 THEN 1 ELSE 0 END), 0)',
        'stars_1',
      )
      .addSelect(
        'COALESCE(SUM(CASE WHEN r.rating = 2 THEN 1 ELSE 0 END), 0)',
        'stars_2',
      )
      .addSelect(
        'COALESCE(SUM(CASE WHEN r.rating = 3 THEN 1 ELSE 0 END), 0)',
        'stars_3',
      )
      .addSelect(
        'COALESCE(SUM(CASE WHEN r.rating = 4 THEN 1 ELSE 0 END), 0)',
        'stars_4',
      )
      .addSelect(
        'COALESCE(SUM(CASE WHEN r.rating = 5 THEN 1 ELSE 0 END), 0)',
        'stars_5',
      )
      .getRawOne();

    const reviewCount = Number(raw?.review_count ?? 0);
    const avgRaw = raw?.avg_rating;
    const avgRating =
      reviewCount > 0 && avgRaw !== null && avgRaw !== undefined
        ? Number(avgRaw)
        : null;

    return {
      review_count: reviewCount,
      avg_rating: avgRating,
      rating_histogram: {
        '1': Number(raw?.stars_1 ?? 0),
        '2': Number(raw?.stars_2 ?? 0),
        '3': Number(raw?.stars_3 ?? 0),
        '4': Number(raw?.stars_4 ?? 0),
        '5': Number(raw?.stars_5 ?? 0),
      },
    };
  }

  /** Minimum visible reviews per store to appear in top/bottom leaderboard (reduces single-review noise). */
  private static readonly STORE_REVIEW_LEADERBOARD_MIN_REVIEWS = 3;
  private static readonly STORE_REVIEW_LEADERBOARD_LIMIT = 5;

  /**
   * Top / bottom stores by average `reviews.rating` in [start, end], same scope as `computeReviewRatingSummary`.
   * Only `status = 'visible'`. Stores below `STORE_REVIEW_LEADERBOARD_MIN_REVIEWS` review count are omitted.
   *
   * **Bottom list is disjoint from top:** stores in `top_rated_stores` are excluded from `bottom_rated_stores`
   * so the two arrays are not the same cohort in reverse order when few stores qualify (e.g. only two stores
   * with ≥ min reviews → bottom can be empty).
   */
  private async computeStoreReviewLeaderboard(
    orgCode: string,
    start: Date,
    end: Date,
    storeScopeIds: number[],
  ): Promise<{
    min_reviews_for_ranking: number;
    top_rated_stores: Array<{
      store_id: number;
      store_name: string;
      avg_rating: number;
      review_count: number;
    }>;
    bottom_rated_stores: Array<{
      store_id: number;
      store_name: string;
      avg_rating: number;
      review_count: number;
    }>;
  }> {
    const minReviews = DashboardService.STORE_REVIEW_LEADERBOARD_MIN_REVIEWS;
    const limit = DashboardService.STORE_REVIEW_LEADERBOARD_LIMIT;

    const buildBase = () => {
      const qb = this.reviewRepository
        .createQueryBuilder('r')
        .innerJoin(Store, 'store', 'store.id = r.store_id')
        .where('store.organization_code = :orgCode', { orgCode })
        .andWhere('r.created_at BETWEEN :start AND :end', { start, end })
        .andWhere('r.status = :reviewStatus', { reviewStatus: 'visible' });
      if (storeScopeIds.length) {
        qb.andWhere('r.store_id IN (:...reviewStoreScopeIds)', {
          reviewStoreScopeIds: storeScopeIds,
        });
      }
      return qb;
    };

    const mapRow = (row: Record<string, unknown>) => ({
      store_id: Number(row.store_id),
      store_name: String(row.store_name ?? ''),
      avg_rating: Number(row.avg_rating),
      review_count: Number(row.review_count),
    });

    const topRaw = await buildBase()
      .select('store.id', 'store_id')
      .addSelect('store.name', 'store_name')
      .addSelect('COUNT(r.id)', 'review_count')
      .addSelect('ROUND(AVG(r.rating)::numeric, 2)', 'avg_rating')
      .groupBy('store.id')
      .addGroupBy('store.name')
      .having('COUNT(r.id) >= :minReviews', { minReviews })
      .orderBy('AVG(r.rating)', 'DESC')
      .addOrderBy('COUNT(r.id)', 'DESC')
      .limit(limit)
      .getRawMany();

    const excludeTopIds = topRaw
      .map((row) => Number((row as Record<string, unknown>).store_id))
      .filter((id) => Number.isInteger(id) && id > 0);

    const bottomQb = buildBase();
    if (excludeTopIds.length > 0) {
      bottomQb.andWhere('store.id NOT IN (:...excludeTopIds)', {
        excludeTopIds,
      });
    }

    const bottomRaw = await bottomQb
      .select('store.id', 'store_id')
      .addSelect('store.name', 'store_name')
      .addSelect('COUNT(r.id)', 'review_count')
      .addSelect('ROUND(AVG(r.rating)::numeric, 2)', 'avg_rating')
      .groupBy('store.id')
      .addGroupBy('store.name')
      .having('COUNT(r.id) >= :minReviews', { minReviews })
      .orderBy('AVG(r.rating)', 'ASC')
      .addOrderBy('COUNT(r.id)', 'DESC')
      .limit(limit)
      .getRawMany();

    return {
      min_reviews_for_ranking: minReviews,
      top_rated_stores: topRaw.map(mapRow),
      bottom_rated_stores: bottomRaw.map(mapRow),
    };
  }

  private scopeStoreEntityIds(
    qb: SelectQueryBuilder<any>,
    scopedStoreIds: number[],
    alias = 's',
  ): SelectQueryBuilder<any> {
    if (scopedStoreIds.length) {
      qb.andWhere(`${alias}.id IN (:...scopedStoreIds)`, { scopedStoreIds });
    }
    return qb;
  }

  /** True if JWT user has a super-level role (platform dashboard / org-wide where allowed). */
  private userHasSuperRole(user: any): boolean {
    const roleIds = Array.isArray(user?.roles)
      ? user.roles.map((role: any) => (typeof role === 'number' ? role : role.id))
      : [];
    return roleIds.some((id: number) =>
      [UserRole.SuperAdmin, UserRole.SuperUser, UserRole.SupportAdmin].includes(
        id,
      ),
    );
  }

  /**
   * Org-wide overall: super roles only.
   * Scoped by storeIds: super (stores must belong to org) or store admin/user (subset of user.stores).
   */
  private async assertOverallKpiScope(
    user: any,
    scopedStoreIds: number[],
    orgCode?: string,
  ): Promise<void> {
    const roleIds = Array.isArray(user?.roles)
      ? user.roles.map((role: any) => (typeof role === 'number' ? role : role.id))
      : [];
    const isSuper = roleIds.some((id: number) =>
      [UserRole.SuperAdmin, UserRole.SuperUser, UserRole.SupportAdmin].includes(
        id,
      ),
    );
    const isStoreStaff = roleIds.some((id: number) =>
      [UserRole.StoreAdmin, UserRole.StoreUser].includes(id),
    );

    if (!scopedStoreIds.length) {
      if (isStoreStaff) {
        throw new ForbiddenException(
          'No stores are assigned to this user; cannot load the overall dashboard.',
        );
      }
      if (!isSuper) {
        throw new ForbiddenException(
          'Only super admin or super user allow to access this dashboard',
        );
      }
      return;
    }

    if (!orgCode) {
      throw new BadRequestException('Organization code is required');
    }

    if (isSuper) {
      const n = await this.storeRepository.count({
        where: { organization_code: orgCode, id: In(scopedStoreIds) },
      });
      if (n !== scopedStoreIds.length) {
        throw new ForbiddenException(
          'One or more stores are not part of this organization',
        );
      }
      return;
    }

    if (isStoreStaff) {
      const userStoreIds = Array.isArray(user?.stores)
        ? user.stores.map((s: any) => (typeof s === 'number' ? s : s.id))
        : [];
      if (
        !scopedStoreIds.every((id) => userStoreIds.includes(id))
      ) {
        throw new ForbiddenException(
          'You do not have access to one or more requested stores',
        );
      }
      const n = await this.storeRepository.count({
        where: { organization_code: orgCode, id: In(scopedStoreIds) },
      });
      if (n !== scopedStoreIds.length) {
        throw new ForbiddenException(
          'One or more stores are not part of this organization',
        );
      }
      return;
    }

    throw new ForbiddenException(
      'Only super admin or super user allow to access this dashboard',
    );
  }

  /**
   * Net revenue basis is derived from {@link userHasSuperRole} (not from the client):
   * - Super: platform take (commission + platform fees).
   * - Store staff: store settlement (GMV − commission − commission GST), same idea as getStoreKpiSummary.
   */
  async getOverallKpiSummary(
    user: any,
    filter: {
      type: string;
      from?: Date;
      to?: Date;
      from_date?: string;
      to_date?: string;
    },
    orgCode?: string,
    storeIds?: number[],
  ) {
    const viewerIsSuper = this.userHasSuperRole(user);
    const scopedStoreIds = this.normalizeStoreIds(storeIds);
    await this.assertOverallKpiScope(user, scopedStoreIds, orgCode);

    const { start, end } = await this.getDateRange(filter);
    const { start: prevStart, end: prevEnd } = this.getPreviousRange(start, end);
    const filterInfo = this.buildDashboardFilterInfo(filter, start, end);

    // Single consolidated query replacing 9 separate store count queries.
    // LEFT JOIN config: determines buyer_not_enabled, ondc_active stores.
    // LEFT JOIN products: determines no_products (KYC-verified, no products) and
    //   buyer_not_enabled (must have at least one active product to be counted).
    // LEFT JOIN distinct order storeIds: determines active_with/without_orders without correlated subqueries.
    // COUNT(DISTINCT CASE WHEN) deduplicates store rows expanded by the product join.
    const storeCardQb = this.storeRepository
      .createQueryBuilder('s')
      .leftJoin('s.config', 'config')
      .leftJoin('s.products', 'p')
      .leftJoin(
        (qb) => qb.select('"storeId"').from(Order, 'o').distinct(true),
        'has_orders',
        'has_orders."storeId" = s.id',
      )
      .where('s.organization_code = :orgCode', { orgCode });
    if (scopedStoreIds.length) {
      storeCardQb.andWhere('s.id IN (:...scopedStoreIds)', {
        scopedStoreIds,
      });
    }
    const storeCardRaw = await storeCardQb
      .select('COUNT(DISTINCT s.id)', 'total_stores')
      .addSelect(`COUNT(DISTINCT CASE WHEN s.status = 'pending' THEN s.id END)`, 'pending_stores')
      .addSelect(`COUNT(DISTINCT CASE WHEN s.status = 'active' THEN s.id END)`, 'active_stores')
      .addSelect(`COUNT(DISTINCT CASE WHEN s.status = 'inactive' THEN s.id END)`, 'inactive_stores')
      .addSelect(`COUNT(DISTINCT CASE WHEN s.is_kyc_verified = false and s.status = 'pending' THEN s.id END)`, 'no_kyc')
      .addSelect(
        `COUNT(DISTINCT CASE WHEN s.status = 'active' AND s.is_kyc_verified = true AND p.id IS NULL THEN s.id END)`,
        'no_products',
      )
      // buyer_not_enabled: ONDC not enabled but store has at least one active product
      // (i.e. seller is ready but not yet visible to buyers)
      .addSelect(
        `COUNT(DISTINCT CASE WHEN s.status = 'active' AND (config.id IS NULL OR config.is_ondc_enabled = false) AND p.status = true THEN s.id END)`,
        'buyer_not_enabled',
      )
      // ondc_active_stores: active stores with ONDC enabled — basis for buyer_visible_store_summary
      .addSelect(
        `COUNT(DISTINCT CASE WHEN s.status = 'active' AND config.is_ondc_enabled = true THEN s.id END)`,
        'ondc_active_stores',
      )
      // active_with_orders / active_without_orders: only ONDC-enabled active stores
      .addSelect(
        `COUNT(DISTINCT CASE WHEN s.status = 'active' AND config.is_ondc_enabled = true AND has_orders."storeId" IS NOT NULL THEN s.id END)`,
        'active_with_orders',
      )
      .addSelect(
        `COUNT(DISTINCT CASE WHEN s.status = 'active' AND config.is_ondc_enabled = true AND has_orders."storeId" IS NULL THEN s.id END)`,
        'active_without_orders',
      )
      .getRawOne();

    const orderStats = await this.scopeOrderStoreIds(
      this.orderRepository
        .createQueryBuilder('o')
        .leftJoin('o.order_items', 'oi')
        .leftJoin('o.store', 's')
        .where('o.created_at BETWEEN :start AND :end', { start, end })
        .andWhere("o.status IN ('completed')")
        .andWhere('s.organization_code = :orgCode', { orgCode }),
      scopedStoreIds,
    )
      .select([
        // GMV = merchandise value (item price + item GST) for billed items only
        // Platform owns delivery, so shipping_charge tracked separately
        // billed_quantity weighting ensures only fulfilled items counted
        'COALESCE(SUM((oi.total_price + oi.gst_price) * (oi.billed_quantity / NULLIF(oi.quantity, 0))), 0) AS total_gmv',

        'COUNT(DISTINCT o.id) AS total_orders',
        'SUM(o.shipping_charge) AS total_delivery',
        'COALESCE(SUM(o.tip_amount), 0) AS total_tips',
      ])
      .getRawOne();

    const prevOrderStats = await this.scopeOrderStoreIds(
      this.orderRepository
        .createQueryBuilder('o')
        .leftJoin('o.order_items', 'oi')
        .leftJoin('o.store', 's')
        .where('o.created_at BETWEEN :start AND :end', { start: prevStart, end: prevEnd })
        .andWhere("o.status IN ('completed')")
        .andWhere('s.organization_code = :orgCode', { orgCode }),
      scopedStoreIds,
    )
      .select([
        // Same GMV formula: merchandise value (items + GST) for billed items only, no shipping
        'COALESCE(SUM((oi.total_price + oi.gst_price) * (oi.billed_quantity / NULLIF(oi.quantity, 0))), 0) AS total_gmv',
        'COUNT(DISTINCT o.id) AS total_orders',
        'SUM(o.shipping_charge) AS total_delivery',
        'COALESCE(SUM(o.tip_amount), 0) AS total_tips',
      ])
      .getRawOne();

    const commissionStats = await this.scopeOrderStoreIds(
      this.orderRepository
        .createQueryBuilder('o')
        .leftJoin('o.order_items', 'oi')
        .leftJoin('o.store', 's')
        .leftJoin('s.config', 'sc')
        .where('o.created_at BETWEEN :start AND :end', { start, end })
        .andWhere("o.status IN ('completed')")
        .andWhere('s.organization_code = :orgCode', { orgCode }),
      scopedStoreIds,
    )
      .select([
        // Commission calculated on GMV (merchandise value) with billed quantity weighting
        // Exclude delivery (platform-owned) and tips (go to delivery riders)
        'COALESCE(SUM((((oi.total_price + oi.gst_price) * (oi.billed_quantity / NULLIF(oi.quantity, 0))) * sc.order_commission_percentage) / 100), 0) AS total_commission'
      ])
      .getRawOne();

    const prevCommissionStats = await this.scopeOrderStoreIds(
      this.orderRepository
        .createQueryBuilder('o')
        .leftJoin('o.order_items', 'oi')
        .leftJoin('o.store', 's')
        .leftJoin('s.config', 'sc')
        .where('o.created_at BETWEEN :start AND :end', { start: prevStart, end: prevEnd })
        .andWhere("o.status IN ('completed')")
        .andWhere('s.organization_code = :orgCode', { orgCode }),
      scopedStoreIds,
    )
      .select([
        // Commission on previous period GMV for trend comparison
        'COALESCE(SUM((((oi.total_price + oi.gst_price) * (oi.billed_quantity / NULLIF(oi.quantity, 0))) * sc.order_commission_percentage) / 100), 0) AS total_commission'
      ])
      .getRawOne();

    let platformFees = 0;
    let prevPlatformFees = 0;
    if (viewerIsSuper) {
      const platformFeeStats = await this.scopeOrderStoreIds(
        this.orderRepository
          .createQueryBuilder('o')
          .leftJoin('o.store', 's')
          .where('o.created_at BETWEEN :start AND :end', { start, end })
          .andWhere("o.status IN ('completed')")
          .andWhere('s.organization_code = :orgCode', { orgCode }),
        scopedStoreIds,
      )
        .select([
          // Platform fees: direct charge + tax on charge + tax on delivery
          'COALESCE(SUM(o.platform_fee + COALESCE(o.platform_fee_tax, 0) + COALESCE(o.delivery_fee_tax, 0)), 0) AS total_platform_fees'
        ])
        .getRawOne();

      const prevPlatformFeeStats = await this.scopeOrderStoreIds(
        this.orderRepository
          .createQueryBuilder('o')
          .leftJoin('o.store', 's')
          .where('o.created_at BETWEEN :start AND :end', { start: prevStart, end: prevEnd })
          .andWhere("o.status IN ('completed')")
          .andWhere('s.organization_code = :orgCode', { orgCode }),
        scopedStoreIds,
      )
        .select([
          'COALESCE(SUM(o.platform_fee + COALESCE(o.platform_fee_tax, 0) + COALESCE(o.delivery_fee_tax, 0)), 0) AS total_platform_fees'
        ])
        .getRawOne();

      platformFees = Number(platformFeeStats?.total_platform_fees || 0);
      prevPlatformFees = Number(prevPlatformFeeStats?.total_platform_fees || 0);
    }

    const orderStatusStats = await this.scopeOrderStoreIds(
      this.orderRepository
        .createQueryBuilder('o')
        .leftJoin('o.store', 's')
        .where('o.created_at BETWEEN :start AND :end', { start, end })
        .andWhere('s.organization_code = :orgCode', { orgCode }),
      scopedStoreIds,
    )
      .select([
        "SUM(CASE WHEN o.status = 'pending' THEN 1 ELSE 0 END) AS new_orders",
        "SUM(CASE WHEN o.status IN ('billed','agent-assigned','agent-arrived-restaurant','packed','picked','out-for-delivery') THEN 1 ELSE 0 END) AS inprogress_orders",
        "SUM(CASE WHEN o.status = 'completed' THEN 1 ELSE 0 END) AS completed_orders",
        "SUM(CASE WHEN o.status = 'cancelled' THEN 1 ELSE 0 END) AS cancelled_orders",
      ])
      .getRawOne();

    const gmv = Number(orderStats?.total_gmv || 0);
    const prevGmv = Number(prevOrderStats?.total_gmv || 0);

    const orders = Number(orderStats?.total_orders || 0);
    const prevOrders = Number(prevOrderStats?.total_orders || 0);

    const aov = orders > 0 ? gmv / orders : 0;
    const prevAov = prevOrders > 0 ? prevGmv / prevOrders : 0;
    const totalTips = Number(orderStats?.total_tips || 0);

    const commission = Number(commissionStats?.total_commission || 0);
    const prevCommission = Number(prevCommissionStats?.total_commission || 0);

    const commissionGST = commission * 0.18;
    const discountsBorne = 0;

    const takeRate = gmv ? (commission / gmv) * 100 : 0;
    const prevCommissionGST = prevCommission * 0.18;

    let netRevenue: number;
    let prevNetRevenue: number;

    if (viewerIsSuper) {
      // Platform aggregator revenue: commission + platform fees - discounts
      // (Commission GST excluded as it's a pass-through tax owed to government)
      netRevenue = commission + platformFees - discountsBorne;
      prevNetRevenue = prevCommission + prevPlatformFees - discountsBorne;
    } else {
      // Store settlement: GMV - commission - commission GST (aligned with getStoreKpiSummary)
      netRevenue = gmv - commission - commissionGST - discountsBorne;
      prevNetRevenue =
        prevGmv - prevCommission - prevCommissionGST - discountsBorne;
    }

    const top_seller_gmv = await this.scopeOrderStoreIds(
      this.orderRepository
        .createQueryBuilder('o')
        .leftJoin('o.order_items', 'oi')
        .leftJoin('o.store', 's')
        .where('o.created_at BETWEEN :start AND :end', { start, end })
        .andWhere("o.status IN ('completed')")
        .andWhere('s.organization_code = :orgCode', { orgCode }),
      scopedStoreIds,
    )
      .select('s.id', 'store_id')
      .addSelect('s.name', 'store_name')
      .addSelect(
        'COALESCE(SUM((oi.total_price + oi.gst_price) * (oi.billed_quantity / NULLIF(oi.quantity, 0))), 0)',
        'gmv',
      )
      .groupBy('s.id')
      .addGroupBy('s.name')
      .orderBy('gmv', 'DESC')
      .limit(5)
      .getRawMany();

    const top_seller_order_count = await this.scopeOrderStoreIds(
      this.orderRepository
        .createQueryBuilder('o')
        .leftJoin('o.store', 's')
        .where('o.created_at BETWEEN :start AND :end', { start, end })
        .andWhere("o.status IN ('completed')")
        .andWhere('s.organization_code = :orgCode', { orgCode }),
      scopedStoreIds,
    )
      .select('s.id', 'store_id')
      .addSelect('s.name', 'store_name')
      .addSelect('COUNT(o.id)', 'total_orders')
      .groupBy('s.id')
      .orderBy('total_orders', 'DESC')
      .limit(5)
      .getRawMany();

    const high_cancel = await this.scopeOrderStoreIds(
      this.orderRepository
        .createQueryBuilder('o')
        .innerJoin('o.store', 's')
        .select('s.id', 'store_id')
        .where('s.organization_code = :orgCode', { orgCode })
        .andWhere('o.created_at BETWEEN :start AND :end', { start, end }),
      scopedStoreIds,
    )
      .addSelect('s.name', 'store_name')
      .addSelect(`SUM(CASE WHEN o.status = 'cancelled' THEN 1 ELSE 0 END)`, 'cancelled')
      .addSelect('COUNT(o.id)', 'total')
      .addSelect(`ROUND((SUM(CASE WHEN o.status = 'cancelled' THEN 1 ELSE 0 END) * 100.0 / COUNT(o.id)), 2)`, 'cancel_rate')
      .groupBy('s.id')
      .addGroupBy('s.name')
      .having('COUNT(o.id) > 5')
      .orderBy('cancel_rate', 'DESC')
      .limit(5)
      .getRawMany();

    const low_fulfill = await this.scopeOrderStoreIds(
      this.orderRepository
        .createQueryBuilder('o')
        .innerJoin('o.store', 's')
        .select('s.id', 'store_id')
        .where('s.organization_code = :orgCode', { orgCode })
        .andWhere('o.created_at BETWEEN :start AND :end', { start, end }),
      scopedStoreIds,
    )
      .addSelect('s.name', 'store_name')
      .addSelect(`SUM(CASE WHEN o.status = 'completed' THEN 1 ELSE 0 END)`, 'delivered')
      .addSelect('COUNT(o.id)', 'total')
      .addSelect(`ROUND((SUM(CASE WHEN o.status = 'completed' THEN 1 ELSE 0 END) * 100.0 / COUNT(o.id)), 2)`, 'fulfil_rate')
      .groupBy('s.id')
      .addGroupBy('s.name')
      .having('COUNT(o.id) > 5')
      .orderBy('fulfil_rate', 'ASC')
      .limit(5)
      .getRawMany();

    // Compare selected period with previous equivalent period (same duration as [start,end]).
    // Aligned with Overall KPI filter presets including last_7_days / last_30_days.
    const decliningTrendSql = `
  SELECT
    s.id as store_id,
    s.name as store_name,
    SUM(CASE WHEN o.created_at BETWEEN $2 AND $3 THEN (oi.total_price + oi.gst_price) * (oi.billed_quantity / NULLIF(oi.quantity, 0)) ELSE 0 END) AS gmv_current_period,
    SUM(CASE WHEN o.created_at BETWEEN $4 AND $5 THEN (oi.total_price + oi.gst_price) * (oi.billed_quantity / NULLIF(oi.quantity, 0)) ELSE 0 END) AS gmv_previous_period
  FROM order_item oi
  INNER JOIN "order" o ON o.id = oi.order_id
  INNER JOIN store s ON s.id = o."storeId"
  WHERE s.organization_code = $1
    AND o.status = 'completed'
    AND o.created_at BETWEEN $4 AND $3
    ${scopedStoreIds.length ? 'AND o."storeId" = ANY($6::int[])' : ''}
  GROUP BY s.id, s.name
  HAVING SUM(CASE WHEN o.created_at BETWEEN $2 AND $3 THEN (oi.total_price + oi.gst_price) * (oi.billed_quantity / NULLIF(oi.quantity, 0)) ELSE 0 END)
        < SUM(CASE WHEN o.created_at BETWEEN $4 AND $5 THEN (oi.total_price + oi.gst_price) * (oi.billed_quantity / NULLIF(oi.quantity, 0)) ELSE 0 END)
  ORDER BY gmv_current_period ASC`;
    const declining_trend = await this.orderRepository.query(
      decliningTrendSql,
      scopedStoreIds.length
        ? [orgCode, start, end, prevStart, prevEnd, scopedStoreIds]
        : [orgCode, start, end, prevStart, prevEnd],
    );

    const profitability = await this.scopeOrderStoreIds(
      this.orderRepository
        .createQueryBuilder('o')
        .innerJoin('o.order_items', 'oi')
        .innerJoin('o.store', 's')
        .innerJoin(Product, 'p', 'p.id = oi.product_id')
        .select('p.id', 'product_id')
        .addSelect('p.name', 'product_name')
        // Weight by fulfilled quantity to exclude cancelled/returned items from product GMV
        .addSelect('COALESCE(SUM((oi.total_price + oi.gst_price) * (oi.billed_quantity / NULLIF(oi.quantity, 0))), 0)', 'gmv')
        .where("o.status = 'completed'")
        .andWhere('s.organization_code = :orgCode', { orgCode })
        .andWhere('o.created_at BETWEEN :start AND :end', { start, end }),
      scopedStoreIds,
    )
      .groupBy('p.id')
      .addGroupBy('p.name')
      .orderBy('gmv', 'DESC')
      .limit(5)
      .getRawMany();

    const top_categories = await this.scopeOrderStoreIds(
      this.orderRepository
        .createQueryBuilder('o')
        .leftJoin('o.store', 's')
        .innerJoin('o.order_items', 'oi')
        .innerJoin(Product, 'p', 'p.id = oi.product_id')
        .innerJoin('p.category', 'c')
        .where('s.organization_code = :orgCode', { orgCode })
        .andWhere("o.status = 'completed'")
        .andWhere('o.created_at BETWEEN :start AND :end', { start, end }),
      scopedStoreIds,
    )
      .select('c.id', 'category_id')
      .addSelect('c.name', 'category_name')
      // Weight by fulfilled quantity to exclude cancelled/returned items from category GMV
      .addSelect('SUM((oi.total_price + oi.gst_price) * ((oi.quantity - COALESCE(oi.cancelled_quantity, 0) - COALESCE(oi.returned_quantity, 0)) / NULLIF(oi.quantity, 0)))', 'gmv')
      .groupBy('c.id')
      .orderBy('gmv', 'DESC')
      .limit(5)
      .getRawMany();

    const cancel_order_rate = await this.scopeOrderStoreIds(
      this.orderRepository
        .createQueryBuilder('o')
        .leftJoin('o.store', 's')
        .innerJoin('o.order_items', 'oi')
        .innerJoin(Product, 'p', 'p.id = oi.product_id')
        .where('s.organization_code = :orgCode', { orgCode })
        .andWhere('o.created_at BETWEEN :start AND :end', { start, end }),
      scopedStoreIds,
    )
      .select('p.id', 'product_id')
      .addSelect('p.name', 'product_name')
      .addSelect(`SUM(CASE WHEN o.status='cancelled' THEN 1 ELSE 0 END)`, 'cancelled')
      .addSelect(`COUNT(o.id)`, 'total')
      .addSelect(
        `ROUND((SUM(CASE WHEN o.status='cancelled' THEN 1 ELSE 0 END) * 100.0 / COUNT(o.id)), 2)`,
        'cancel_rate'
      )
      .groupBy('p.id')
      .having('COUNT(o.id) > 5')
      .orderBy('cancel_rate', 'DESC')
      .getRawMany();

    const item_return_rate = await this.scopeOrderStoreIds(
      this.orderRepository
        .createQueryBuilder('o')
        .leftJoin('o.store', 's')
        .innerJoin('o.order_items', 'oi')
        .innerJoin(Product, 'p', 'p.id = oi.product_id')
        .where('s.organization_code = :orgCode', { orgCode })
        .andWhere('o.created_at BETWEEN :start AND :end', { start, end }),
      scopedStoreIds,
    )
      .select('p.id', 'product_id')
      .addSelect('p.name', 'product_name')
      .addSelect('SUM(oi.returned_quantity)', 'returned')
      .addSelect('SUM(oi.quantity)', 'sold')
      .addSelect(
        'ROUND((SUM(oi.returned_quantity) * 100.0 / SUM(oi.quantity)), 2)',
        'return_rate'
      )
      .groupBy('p.id')
      .orderBy('return_rate', 'DESC')
      .limit(5)
      .getRawMany();

    const productOverviewRaw = await this.scopeStoreEntityIds(
      this.productRepository
        .createQueryBuilder('p')
        .leftJoin('p.store', 's')
        .innerJoin('s.config', 'config')
        .where('s.organization_code = :orgCode', { orgCode })
        .andWhere('s.status = :storeStatus', { storeStatus: 'active' })
        .andWhere('config.is_ondc_enabled = :isOndcEnabled', { isOndcEnabled: true }),
      scopedStoreIds,
    )
      .select('COUNT(p.id)', 'total_products')
      .addSelect(`COUNT(CASE WHEN p.status = true THEN 1 END)`, 'active_products')
      .addSelect(`COUNT(CASE WHEN p.status = false THEN 1 END)`, 'inactive_products')
      .getRawOne();

    const orderedProductsRaw = await this.scopeOrderStoreIds(
      this.orderRepository
        .createQueryBuilder('o')
        .leftJoin('o.order_items', 'oi')
        .leftJoin('o.store', 's')
        .where('s.organization_code = :orgCode', { orgCode })
        .andWhere("o.status IN ('completed')"),
      scopedStoreIds,
    )
      .select('COUNT(DISTINCT oi.product_id)', 'ordered_products')
      .getRawOne();

    const superAdminRoleIds = [
      UserRole.SuperAdmin,
      UserRole.SuperUser,
      UserRole.SupportAdmin,
    ];
    const storeUserRoleIds = [
      UserRole.StoreAdmin,
      UserRole.StoreUser,
    ];

    const orderAcceptanceBaseQb = this.auditLogRepository
      .createQueryBuilder('al')
      .leftJoin('al.updated_by', 'u')
      .leftJoin('u.roles', 'r')
      .innerJoin('al.order', 'accepted_order')
      .innerJoin('accepted_order.store', 'accepted_store')
      .where('al.type = :auditType', { auditType: 'order' })
      .andWhere('al.status = :auditStatus', { auditStatus: 'billed' })
      .andWhere('al.created_at BETWEEN :start AND :end', { start, end })
      .andWhere('accepted_store.organization_code = :orgCode', { orgCode });
    if (scopedStoreIds.length) {
      orderAcceptanceBaseQb.andWhere(
        'accepted_store.id IN (:...scopedStoreIds)',
        { scopedStoreIds },
      );
    }
    orderAcceptanceBaseQb
      .select('accepted_order.id', 'order_id')
      .addSelect(
        'MAX(CASE WHEN r.id IN (:...superAdminRoleIds) THEN 1 ELSE 0 END)',
        'is_super_admin',
      )
      .addSelect(
        'MAX(CASE WHEN r.id IN (:...storeUserRoleIds) THEN 1 ELSE 0 END)',
        'is_store_user',
      )
      .groupBy('accepted_order.id')
      .setParameters({
        superAdminRoleIds,
        storeUserRoleIds,
      });

    const orderAcceptanceSummaryRaw = await this.auditLogRepository.manager
      .createQueryBuilder()
      .select('COUNT(acceptance.order_id)', 'total_accepted_orders')
      .addSelect(
        'COALESCE(SUM(CASE WHEN acceptance.is_super_admin = 1 THEN 1 ELSE 0 END), 0)',
        'accepted_by_super_admin',
      )
      .addSelect(
        'COALESCE(SUM(CASE WHEN acceptance.is_super_admin = 0 AND acceptance.is_store_user = 1 THEN 1 ELSE 0 END), 0)',
        'accepted_by_store_admin_user',
      )
      .from(`(${orderAcceptanceBaseQb.getQuery()})`, 'acceptance')
      .setParameters(orderAcceptanceBaseQb.getParameters())
      .getRawOne();

    // Customer repeat / new metrics: see `computeCustomerRepeatMetrics` JSDoc for classification rules.
    // Super: org-wide store scope ([]). Store staff: same `scoped_store_ids` as the rest of this overall KPI.
    const customerRepeatStoreScope = viewerIsSuper ? [] : scopedStoreIds;
    const customerRepeatMetrics = await this.computeCustomerRepeatMetrics(
      orgCode || '',
      start,
      end,
      customerRepeatStoreScope,
    );

    const reviewRatingStoreScope = viewerIsSuper ? [] : scopedStoreIds;
    const reviewRatingSummary = await this.computeReviewRatingSummary(
      orgCode || '',
      start,
      end,
      reviewRatingStoreScope,
    );

    const storeReviewLeaderboard = await this.computeStoreReviewLeaderboard(
      orgCode || '',
      start,
      end,
      reviewRatingStoreScope,
    );

    // Order preparation SLA metrics: Time from order creation to invoice 'packed' status
    // Agreed SLA from invoice.preparation_time (ISO 8601 Duration), actual time from order creation to packed audit event
    const prepTimeSlaBaseQb = this.scopeOrderStoreIds(
      this.orderRepository
        .createQueryBuilder('order')
        .innerJoin('order.store', 'store')
        .leftJoin('order.invoices', 'invoice', 'invoice.type = :invoiceType', { invoiceType: 'bill' })
        .leftJoin(
          (subquery) => {
            return subquery
              .select('MIN(audit.created_at)', 'first_packed_at')
              .addSelect('audit.invoice_id', 'invoice_id')
              .from(AuditLog, 'audit')
              .where('audit.type = :auditType', { auditType: 'invoice' })
              .andWhere('audit.status = :packedStatus', { packedStatus: 'packed' })
              .groupBy('audit.invoice_id');
          },
          'first_packed',
          'first_packed.invoice_id = invoice.id'
        )
        .where('store.organization_code = :orgCode', { orgCode })
        .andWhere('order.created_at BETWEEN :start AND :end', { start, end })
        .andWhere('invoice.id IS NOT NULL')
        .andWhere('invoice.preparation_time IS NOT NULL')
        .andWhere('first_packed.first_packed_at IS NOT NULL'),
      scopedStoreIds,
      'order',
    )
      .select('order.id', 'order_id')
      .addSelect('invoice.preparation_time', 'agreed_sla_duration')
      .addSelect(
        'EXTRACT(EPOCH FROM CAST(invoice.preparation_time AS interval)) / 60.0',
        'agreed_sla_minutes'
      )
      .addSelect(
        'EXTRACT(EPOCH FROM (first_packed.first_packed_at - order.created_at)) / 60.0',
        'actual_prep_time_minutes'
      )
      .addSelect(
        'CASE WHEN (EXTRACT(EPOCH FROM (first_packed.first_packed_at - order.created_at)) / 60.0) <= (EXTRACT(EPOCH FROM CAST(invoice.preparation_time AS interval)) / 60.0) THEN true ELSE false END',
        'sla_met'
      );

    const prepTimeSlaMetricsRaw = await this.orderRepository.manager
      .createQueryBuilder()
      .select('COUNT(sla_time.order_id)', 'total_orders_with_sla')
      .addSelect(
        'COUNT(CASE WHEN sla_time.sla_met = true THEN 1 END)',
        'sla_met_count'
      )
      .addSelect(
        'COUNT(CASE WHEN sla_time.sla_met = false THEN 1 END)',
        'sla_breached_count'
      )
      .addSelect(
        'ROUND(100.0 * COUNT(CASE WHEN sla_time.sla_met = true THEN 1 END) / NULLIF(COUNT(sla_time.order_id), 0), 2)',
        'sla_compliance_percentage'
      )
      .from(`(${prepTimeSlaBaseQb.getQuery()})`, 'sla_time')
      .setParameters({ ...prepTimeSlaBaseQb.getParameters(), orgCode, start, end })
      .getRawOne();

    return {
      filter: filterInfo,
      meta: {
        scoped_store_ids:
          scopedStoreIds.length > 0 ? scopedStoreIds : null,
        net_revenue_basis: viewerIsSuper ? 'platform' : 'store_settlement',
        scope:
          viewerIsSuper && scopedStoreIds.length === 0
            ? 'organization'
            : 'stores',
        /** Where repeat/new counts run: org all stores vs `scoped_store_ids` (see `computeCustomerRepeatMetrics`). */
        customer_repeat_metrics_scope: viewerIsSuper
          ? 'organization'
          : 'stores',
        /** Where review stars aggregate: same scope rules as `customer_repeat_metrics_scope`. */
        review_rating_summary_scope: viewerIsSuper ? 'organization' : 'stores',
      },
      store_cards: {
        total_stores: Number(storeCardRaw?.total_stores ?? 0),
        pending_stores: Number(storeCardRaw?.pending_stores ?? 0),
        active_stores: Number(storeCardRaw?.active_stores ?? 0),
        inactive_stores: Number(storeCardRaw?.inactive_stores ?? 0),
        no_kyc: Number(storeCardRaw?.no_kyc ?? 0),
        no_products: Number(storeCardRaw?.no_products ?? 0),
        buyer_not_enabled: Number(storeCardRaw?.buyer_not_enabled ?? 0),
        buyer_visible_store_summary: {
          total_stores: Number(storeCardRaw?.ondc_active_stores ?? 0),
          with_orders: Number(storeCardRaw?.active_with_orders ?? 0),
          without_orders: Number(storeCardRaw?.active_without_orders ?? 0),
        },
      },
      financials: (() => {
        const gmv_change_pct = this.calculateChange(gmv, prevGmv);
        const orders_change_pct = this.calculateChange(orders, prevOrders);
        const aov_change_pct = this.calculateChange(aov, prevAov);
        const net_revenue_change_pct = this.calculateChange(
          netRevenue,
          prevNetRevenue,
        );

        const resolveTrend = (pct: number | null) => {
          if (pct === null || pct === undefined) return 'neutral';
          if (pct > 0) return 'increase';
          if (pct < 0) return 'decrease';
          return 'neutral';
        };

        return {
          gmv: Math.round(gmv * 100) / 100,
          gmv_change_pct: gmv_change_pct !== null && gmv_change_pct !== undefined ? Math.round(gmv_change_pct * 100) / 100 : null,
          gmv_trend: resolveTrend(gmv_change_pct),
          orders,
          orders_change_pct: orders_change_pct !== null && orders_change_pct !== undefined ? Math.round(orders_change_pct * 100) / 100 : null,
          orders_trend: resolveTrend(orders_change_pct),
          aov: Math.round(aov * 100) / 100,
          aov_change_pct: aov_change_pct !== null && aov_change_pct !== undefined ? Math.round(aov_change_pct * 100) / 100 : null,
          aov_trend: resolveTrend(aov_change_pct),
          takeRate: Math.round(takeRate * 100) / 100,
          netRevenue: Math.round(netRevenue * 100) / 100,
          net_revenue_change_pct: net_revenue_change_pct !== null && net_revenue_change_pct !== undefined ? Math.round(net_revenue_change_pct * 100) / 100 : null,
          net_revenue_trend: resolveTrend(net_revenue_change_pct),
        };
      })(),
      order_status: (() => {
        const newCount = Number(orderStatusStats?.new_orders || 0);
        const inprogressCount = Number(orderStatusStats?.inprogress_orders || 0);
        const completedCount = Number(orderStatusStats?.completed_orders || 0);
        const cancelledCount = Number(orderStatusStats?.cancelled_orders || 0);
        const totalCount =
          newCount + inprogressCount + completedCount + cancelledCount;

        return {
          total: totalCount,
          new: newCount,
          inprogress: inprogressCount,
          completed: completedCount,
          cancelled: cancelledCount,
        };
      })(),
      order_acceptance_summary: {
        total_accepted_orders: Number(orderAcceptanceSummaryRaw?.total_accepted_orders ?? 0),
        accepted_by_super_admin: Number(orderAcceptanceSummaryRaw?.accepted_by_super_admin ?? 0),
        accepted_by_store_admin_user: Number(orderAcceptanceSummaryRaw?.accepted_by_store_admin_user ?? 0),
      },
      customer_repeat_metrics: customerRepeatMetrics,
      review_rating_summary: reviewRatingSummary,
      store_review_leaderboard: storeReviewLeaderboard,
      prep_time_sla_metrics: {
        total_orders_with_sla: Number(prepTimeSlaMetricsRaw?.total_orders_with_sla ?? 0),
        sla_met: Number(prepTimeSlaMetricsRaw?.sla_met_count ?? 0),
        sla_breached: Number(prepTimeSlaMetricsRaw?.sla_breached_count ?? 0),
        sla_compliance_percentage: Number(prepTimeSlaMetricsRaw?.sla_compliance_percentage ?? 0),
      },
      product_overview: {
        total_products: Number(productOverviewRaw?.total_products || 0),
        active_products: Number(productOverviewRaw?.active_products || 0),
        inactive_products: Number(productOverviewRaw?.inactive_products || 0),
        ordered_products: Number(orderedProductsRaw?.ordered_products || 0),
      },
      seller_product_performance: {
        top_sellers: {
          top_seller_gmv,
          top_seller_order_count
        },
        under_performers: {
          declining_trend,
          high_cancel,
          low_fulfill
        },
        top_products: {
          top_categories,
          profitability
        },
        cancel_order_rate,
        item_return_rate
      },
    };
  }

  /**
   * Validates that a user has access to a specific store within an organization.
   * Enforces multi-tenant isolation by checking:
   * 1. Store exists and belongs to the organization
   * 2. Store is mapped to the user
   * 3. User has appropriate roles for store access
   * 
   * @param user - Request user object with roles and stores
   * @param storeId - Store ID to access
   * @param orgCode - Organization code for tenant isolation
   * @param allowedRoles - Array of role IDs allowed to access store dashboard
   * @returns Store entity if all validations pass
   * @throws ForbiddenException - If user lacks permission or store access
   * @throws BadRequestException - If store doesn't exist
   */
  private async validateStoreAccess(
    user: any,
    storeId: number,
    orgCode: string | undefined,
    allowedRoles: number[],
  ) {
    const userRoles = Array.isArray(user?.roles)
      ? user.roles.map((r: any) => typeof r === 'number' ? r : r.id)
      : [];
    const isSuperAdmin = userRoles.some((r: number) => [1, 2, 5].includes(r)); // Super Admin/User roles
    const hasRequiredRole = userRoles.some((r: number) => allowedRoles.includes(r));

    if (!hasRequiredRole && !isSuperAdmin) {
      throw new ForbiddenException(
        'Insufficient permissions: only store admin or store user roles can access this dashboard',
      );
    }

    // Validate organization code is provided
    if (!orgCode) {
      throw new BadRequestException('Organization code is required');
    }

    // Validate user has stores mapped
    const userStoreIds = isSuperAdmin ? [storeId] :
      Array.isArray(user?.stores)
        ? user.stores.map((s: any) => typeof s === 'number' ? s : s.id)
        : [];

    if (!userStoreIds.length) {
      throw new ForbiddenException('User does not have access to any stores');
    }

    // Validate store is in user's store list (user-level access control)
    if (!userStoreIds.includes(storeId)) {
      throw new ForbiddenException(
        `Store ${storeId} is not assigned to this user`,
      );
    }

    // Multi-tenant isolation: Verify store exists and belongs to org (DB-level access control)
    const store = await this.storeRepository.findOne({
      where: {
        id: storeId,
        organization_code: orgCode
      },
      select: ['id', 'name', 'organization_code', 'status'],
    });

    if (!store) {
      throw new ForbiddenException(
        `Store ${storeId} does not exist in organization ${orgCode}`,
      );
    }

    return store;
  }

  async getStoreKpiSummary(
    user: any,
    storeId: number,
    filter: {
      type: string;
      from?: Date;
      to?: Date;
      from_date?: string;
      to_date?: string;
    },
    orgCode?: string,
  ) {
    const allowedRoles = [3, 4]; // Store Admin, Store User

    // Validate store access before processing (enforces multi-tenant isolation)
    const store = await this.validateStoreAccess(user, storeId, orgCode, allowedRoles);

    const { start, end } = await this.getDateRange(filter);
    const { start: prevStart, end: prevEnd } = this.getPreviousRange(start, end);

    const orderStats = await this.orderRepository
      .createQueryBuilder('o')
      .leftJoin('o.order_items', 'oi')
      .leftJoin('o.store', 's')
      .where('o.created_at BETWEEN :start AND :end', { start, end })
      .andWhere("o.status IN ('completed')")
      .andWhere('o.storeId = :storeId', { storeId })
      .andWhere('s.organization_code = :orgCode', { orgCode })
      .select([
        // GMV = merchandise value (items + GST) for billed items only
        'COALESCE(SUM((oi.total_price + oi.gst_price) * (oi.billed_quantity / NULLIF(oi.quantity, 0))), 0) AS total_gmv',
        'COUNT(DISTINCT o.id) AS total_orders',
        'COALESCE(SUM(o.tip_amount), 0) AS total_tips',
      ])
      .getRawOne();

    const prevOrderStats = await this.orderRepository
      .createQueryBuilder('o')
      .leftJoin('o.order_items', 'oi')
      .leftJoin('o.store', 's')
      .where('o.created_at BETWEEN :start AND :end', { start: prevStart, end: prevEnd })
      .andWhere("o.status IN ('completed')")
      .andWhere('o.storeId = :storeId', { storeId })
      .andWhere('s.organization_code = :orgCode', { orgCode })
      .select([
        // Same GMV formula: merchandise value (items + GST) for comparison period
        'COALESCE(SUM((oi.total_price + oi.gst_price) * (oi.billed_quantity / NULLIF(oi.quantity, 0))), 0) AS total_gmv',
        'COUNT(DISTINCT o.id) AS total_orders',
        'COALESCE(SUM(o.tip_amount), 0) AS total_tips',
      ])
      .getRawOne();

    const commissionStats = await this.orderRepository
      .createQueryBuilder('o')
      .leftJoin('o.order_items', 'oi')
      .leftJoin('o.store', 's')
      .leftJoin('s.config', 'sc')
      .where('o.created_at BETWEEN :start AND :end', { start, end })
      .andWhere("o.status IN ('completed')")
      .andWhere('o.storeId = :storeId', { storeId })
      .andWhere('s.organization_code = :orgCode', { orgCode })
      .select([
        // Commission on GMV with billed quantity weighting, not on total_amount
        'COALESCE(SUM((((oi.total_price + oi.gst_price) * (oi.billed_quantity / NULLIF(oi.quantity, 0))) * sc.order_commission_percentage) / 100), 0) AS total_commission',
      ])
      .getRawOne();

    const prevCommissionStats = await this.orderRepository
      .createQueryBuilder('o')
      .leftJoin('o.order_items', 'oi')
      .leftJoin('o.store', 's')
      .leftJoin('s.config', 'sc')
      .where('o.created_at BETWEEN :start AND :end', { start: prevStart, end: prevEnd })
      .andWhere("o.status IN ('completed')")
      .andWhere('o.storeId = :storeId', { storeId })
      .andWhere('s.organization_code = :orgCode', { orgCode })
      .select([
        // Previous period commission on GMV for trend comparison
        'COALESCE(SUM((((oi.total_price + oi.gst_price) * (oi.billed_quantity / NULLIF(oi.quantity, 0))) * sc.order_commission_percentage) / 100), 0) AS total_commission',
      ])
      .getRawOne();

    const platformFeeStats = await this.orderRepository
      .createQueryBuilder('o')
      .leftJoin('o.store', 's')
      .where('o.created_at BETWEEN :start AND :end', { start, end })
      .andWhere("o.status IN ('completed')")
      .andWhere('o.storeId = :storeId', { storeId })
      .andWhere('s.organization_code = :orgCode', { orgCode })
      .select([
        // Platform fees aggregation for single store
        'COALESCE(SUM(o.platform_fee + COALESCE(o.platform_fee_tax, 0) + COALESCE(o.delivery_fee_tax, 0)), 0) AS total_platform_fees'
      ])
      .getRawOne();

    const prevPlatformFeeStats = await this.orderRepository
      .createQueryBuilder('o')
      .leftJoin('o.store', 's')
      .where('o.created_at BETWEEN :start AND :end', { start: prevStart, end: prevEnd })
      .andWhere("o.status IN ('completed')")
      .andWhere('o.storeId = :storeId', { storeId })
      .andWhere('s.organization_code = :orgCode', { orgCode })
      .select([
        // Previous period platform fees
        'COALESCE(SUM(o.platform_fee + COALESCE(o.platform_fee_tax, 0) + COALESCE(o.delivery_fee_tax, 0)), 0) AS total_platform_fees'
      ])
      .getRawOne();

    const orderStatusStats = await this.orderRepository
      .createQueryBuilder('o')
      .leftJoin('o.store', 's')
      .where('o.created_at BETWEEN :start AND :end', { start, end })
      .andWhere('o.storeId = :storeId', { storeId })
      .andWhere('s.organization_code = :orgCode', { orgCode })
      .select([
        "SUM(CASE WHEN o.status = 'pending' THEN 1 ELSE 0 END) AS new_orders",
        "SUM(CASE WHEN o.status IN ('billed','agent-assigned','agent-arrived-restaurant','packed','picked','out-for-delivery') THEN 1 ELSE 0 END) AS inprogress_orders",
        "SUM(CASE WHEN o.status = 'completed' THEN 1 ELSE 0 END) AS completed_orders",
        "SUM(CASE WHEN o.status = 'cancelled' THEN 1 ELSE 0 END) AS cancelled_orders",
      ])
      .getRawOne();

    const gmv = Number(orderStats?.total_gmv || 0);
    const prevGmv = Number(prevOrderStats?.total_gmv || 0);
    const orders = Number(orderStats?.total_orders || 0);
    const prevOrders = Number(prevOrderStats?.total_orders || 0);
    const aov = orders > 0 ? gmv / orders : 0;
    const prevAov = prevOrders > 0 ? prevGmv / prevOrders : 0;

    const commission = Number(commissionStats?.total_commission || 0);
    const prevCommission = Number(prevCommissionStats?.total_commission || 0);
    const commissionGST = commission * 0.18;
    const discountsBorne = 0;
    const takeRate = gmv ? (commission / gmv) * 100 : 0;
    // Store settlement = GMV - Commission - CommissionGST (what store owner receives)
    // Platform fees & delivery charges are paid by buyer, not deducted from store
    const netRevenue =
      gmv - commission - (commission * 0.18) - discountsBorne;

    const prevCommissionGST = prevCommission * 0.18;
    // Previous period store settlement for trend comparison
    const prevNetRevenue =
      prevGmv - prevCommission - prevCommissionGST - discountsBorne;

    const resolveTrend = (pct: number | null) => {
      if (pct === null || pct === undefined) return 'neutral';
      if (pct > 0) return 'increase';
      if (pct < 0) return 'decrease';
      return 'neutral';
    };

    const gmv_change_pct = this.calculateChange(gmv, prevGmv);
    const orders_change_pct = this.calculateChange(orders, prevOrders);
    const aov_change_pct = this.calculateChange(aov, prevAov);
    const net_revenue_change_pct = this.calculateChange(netRevenue, prevNetRevenue);

    const groupBy: 'day' | 'week' | 'month' | 'time' =
      filter.type === 'today'
        ? 'time'
        : filter.type === 'this_week' ||
            filter.type === 'last_7_days' ||
            filter.type === 'last_30_days'
          ? 'day'
          : 'week';

    const stats = await this.getOrderDashboardStats(
      storeId,
      orgCode || '',
      start,
      end,
      groupBy,
    );

    const productTotals = stats?.products ?? stats?.product_totals ?? undefined;
    const topSellingItems = stats?.topSellingItems ?? [];

    const newCount = Number(orderStatusStats?.new_orders || 0);
    const inprogressCount = Number(orderStatusStats?.inprogress_orders || 0);
    const completedCount = Number(orderStatusStats?.completed_orders || 0);
    const cancelledCount = Number(orderStatusStats?.cancelled_orders || 0);

    const filterInfo = this.buildDashboardFilterInfo(filter, start, end);

    // Same new/returning rules as overall KPI (`computeCustomerRepeatMetrics`), scoped to this store only.
    const customerRepeatMetrics = await this.computeCustomerRepeatMetrics(
      orgCode || '',
      start,
      end,
      [storeId],
    );

    const reviewRatingSummary = await this.computeReviewRatingSummary(
      orgCode || '',
      start,
      end,
      [storeId],
    );

    return {
      filter: filterInfo,
      store_id: store.id,
      store_name: store.name,
      financials: {
        gmv: Math.round(gmv * 100) / 100,
        gmv_change_pct: gmv_change_pct !== null && gmv_change_pct !== undefined
          ? Math.round(gmv_change_pct * 100) / 100
          : null,
        gmv_trend: resolveTrend(gmv_change_pct),
        orders,
        orders_change_pct: orders_change_pct !== null && orders_change_pct !== undefined
          ? Math.round(orders_change_pct * 100) / 100
          : null,
        orders_trend: resolveTrend(orders_change_pct),
        aov: Math.round(aov * 100) / 100,
        aov_change_pct: aov_change_pct !== null && aov_change_pct !== undefined
          ? Math.round(aov_change_pct * 100) / 100
          : null,
        aov_trend: resolveTrend(aov_change_pct),
        takeRate: Math.round(takeRate * 100) / 100,
        netRevenue: Math.round(netRevenue * 100) / 100,
        net_revenue_change_pct: net_revenue_change_pct !== null && net_revenue_change_pct !== undefined
          ? Math.round(net_revenue_change_pct * 100) / 100
          : null,
        net_revenue_trend: resolveTrend(net_revenue_change_pct),
      },
      order_status: {
        total: newCount + inprogressCount + completedCount + cancelledCount,
        new: newCount,
        inprogress: inprogressCount,
        completed: completedCount,
        cancelled: cancelledCount,
      },
      customer_repeat_metrics: customerRepeatMetrics,
      review_rating_summary: reviewRatingSummary,
      orders_trend: stats?.order_trend ?? [],
      revenue_trend: stats?.revenue_trend ?? [],
      menu_overview: {
        total_products: Number(productTotals?.total_products ?? 0),
        active_products: Number(productTotals?.active_products ?? 0),
        inactive_products: Number(productTotals?.inactive_products ?? 0),
        ordered_products: Number(productTotals?.ordered_products ?? 0),
      },
      top_selling_items: topSellingItems ?? [],
      // Keep response extensible; can add customer_overview later
    };
  }

}
