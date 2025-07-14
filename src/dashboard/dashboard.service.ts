import { ForbiddenException, Injectable } from '@nestjs/common';
import { CreateDashboardDto } from './dto/create-dashboard.dto';
import { Between, In, LessThanOrEqual, Repository } from 'typeorm';
import { Store } from 'src/stores/entities/store.entity';
import { InjectRepository } from '@nestjs/typeorm';
import { Order } from 'src/orders/entities/order.entity';
import { Customer } from 'src/customers/entities/customer.entity';
import { Product } from 'src/products/entities/product.entity';
import { OrderItem } from 'src/orders/entities/order-item.entity';
import { Invoice } from 'src/invoices/entities/invoice.entity';
import { generateDateRange } from 'src/shared/utils/util';
import { UserRole } from 'src/config/constants';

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
    private invoiceRepository: Repository<Invoice>
  ) { }

  async getSuperAdminOverview(
    startDate?: Date,
    endDate?: Date,
    groupBy: 'day' | 'week' | 'month' | 'year' = 'day'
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

    const [total_sellers, total_orders, total_customers] = await Promise.all([
      this.storeRepository.count({
        where: { status: In(['active', 'inactive']) },
      }),
      this.orderRepository.count(),
      this.customerRepository.count(),
    ]);

    const new_seller = await this.storeRepository.count({
      where: {
        status: 'pending'
      },
    });

    const dateList = generateDateRange(start, end, groupBy);

    const newSellerCounts: number[] = [];
    const totalSellerCounts: number[] = [];
    const orderCounts: number[] = [];
    const salesCounts: number[] = [];

    for (const d of dateList) {
      const dayStart = new Date(`${d}T00:00:00Z`);
      const dayEnd = new Date(`${d}T23:59:59Z`);

      const [newCount, totalCount, orderCount, salesRaw] = await Promise.all([
        this.storeRepository.count({
          where: {
            status: 'pending',
            created_at: Between(dayStart, dayEnd),
          },
        }),
        this.storeRepository.count({
          where: {
            status: In(['active', 'inactive']),
            created_at: Between(dayStart, dayEnd),
          },
        }),
        this.orderRepository.count({
          where: {
            created_at: Between(dayStart, dayEnd),
          },
        }),
        this.orderRepository
          .createQueryBuilder('order')
          .select('SUM(order.total_amount)', 'sum')
          .where('order.created_at BETWEEN :start AND :end', { start: dayStart, end: dayEnd })
          .getRawOne(),
      ]);

      newSellerCounts.push(newCount);
      totalSellerCounts.push(totalCount);
      orderCounts.push(orderCount);
      salesCounts.push(Number(salesRaw?.sum || 0));
    }

    const totalOrdersGroupedRaw = await this.orderRepository
      .createQueryBuilder('order')
      .select(`DATE_TRUNC('${groupBy}', order.created_at)`, 'date')
      .addSelect('COUNT(order.id)', 'count')
      .where('order.created_at BETWEEN :start AND :end', { start, end })
      .groupBy('date')
      .orderBy('date', 'ASC')
      .getRawMany();

    // const groupedDateList = generateDateRange(start, end, groupBy);
    // const orderMap = new Map<number, number>(
    //   totalOrdersGroupedRaw.map((r) => [new Date(r.date).getTime(), Number(r.count)])
    // );

    // const totalOrdersGrouped = groupedDateList.map((d) => ({
    //   x: d,
    //   y: orderMap.get(new Date(d).getTime()) || 0,
    // }));

    const formatXY = (counts: number[], dates: string[]): { x: string; y: number }[] =>
      counts.map((y, i) => ({ x: dates[i], y }));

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
    const storeId = user.stores[0];

    // let start: Date | undefined = dateRange?.start ? new Date(dateRange.start) : undefined;
    // let end: Date | undefined = dateRange?.end ? new Date(dateRange.end) : undefined;
    const nowDate = new Date();

    const start = dateRange?.start
      ? new Date(`${dateRange?.start.toISOString().split('T')[0]}T00:00:00Z`)
      : new Date(`${nowDate.toISOString().split('T')[0]}T00:00:00Z`);
    const end = dateRange?.end
      ? new Date(`${dateRange?.end.toISOString().split('T')[0]}T23:59:59Z`)
      : new Date(`${nowDate.toISOString().split('T')[0]}T23:59:59Z`);


    const generateDateList = (start: Date, end: Date, groupBy: string): string[] => {
      const dates: string[] = [];
      let current = new Date(start);

      while (current <= end) {
        if (groupBy === 'day') {
          dates.push(`${current.getUTCFullYear()}-${String(current.getUTCMonth() + 1).padStart(2, '0')}-${String(current.getUTCDate()).padStart(2, '0')}`);
          current.setUTCDate(current.getUTCDate() + 1);
        } else if (groupBy === 'week') {
          dates.push(formatDateKey(current));
          current.setUTCDate(current.getUTCDate() + 7);
        } else if (groupBy === 'month') {
          dates.push(`${current.getUTCFullYear()}-${String(current.getUTCMonth() + 1).padStart(2, '0')}`);
          current.setUTCMonth(current.getUTCMonth() + 1);
        } else if (groupBy === 'year') {
          dates.push(`${current.getUTCFullYear()}`);
          current.setUTCFullYear(current.getUTCFullYear() + 1);
        }
      }

      return dates;
    };

    const formatDateKey = (d: Date) => {
      if (groupBy === 'day') {
        return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
      } else if (groupBy === 'week') {
        const day = d.getUTCDay();
        const diff = day === 0 ? -6 : 1 - day;
        d.setUTCDate(d.getUTCDate() + diff);
        return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
      } else if (groupBy === 'month') {
        return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
      } else {
        return `${d.getUTCFullYear()}`;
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
      where: { store: { id: storeId } },
    });

    // Total orders
    const totalOrdersRaw = await applyDateRange(
      this.storeRepository
        .createQueryBuilder('store')
        .leftJoin('store.orders', 'o')
        .where('store.id = :id', { id: storeId }),
      'o.created_at',
    )
      .select('COUNT(o.id)', 'totalOrders')
      .getRawOne();

    const totalCustomersRaw = await applyDateRange(
      this.storeRepository
        .createQueryBuilder('store')
        .leftJoin('store.orders', 'o')
        .leftJoin('o.customer', 'c')
        .where('store.id = :id', { id: storeId }),
      'o.created_at',
    )
      .select('COUNT(DISTINCT c.id)', 'totalCustomers')
      .getRawOne();

    const totalSalesRaw = await applyDateRange(
      this.storeRepository
        .createQueryBuilder('store')
        .leftJoin('store.orders', 'o')
        .where('store.id = :id', { id: storeId }),
      'o.created_at',
    )
      .select('SUM(o.total_amount)', 'totalSales')
      .getRawOne();

    const total_orders = Number(totalOrdersRaw?.totalOrders || 0);
    const total_customers = Number(totalCustomersRaw?.totalCustomers || 0);
    const total_sales_value = Number(totalSalesRaw?.totalSales || 0);

    // Sales over time
    let sales_over_time: { x: string; y: number }[] = [];
    if (start && end) {
      const salesOverTimeRaw = await applyDateRange(
        this.storeRepository
          .createQueryBuilder('store')
          .leftJoin('store.orders', 'o')
          .where('store.id = :id', { id: storeId }),
        'o.created_at',
      )
        .select(`DATE_TRUNC('${groupBy}', o.created_at) AS date`)
        .addSelect('SUM(o.total_amount)', 'total')
        .groupBy('date')
        .orderBy('date', 'ASC')
        .getRawMany();

      const salesMap = new Map<string, number>();
      salesOverTimeRaw.forEach((r: any) => {
        salesMap.set(formatDateKey(new Date(r.date)), Number(r.total));
      });

      sales_over_time = dateList.map(d => ({
        x: d,
        y: salesMap.get(d) || 0,
      }));
    }

    const sales_category_list = { new: 0, completed: 0, in_progress: 0 };

    const now = new Date();
    const todayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0));
    const todayEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 23, 59, 59, 999));

    const orderStatusTodayRaw = await this.orderRepository
      .createQueryBuilder('o')
      .where('o.storeId = :id', { id: storeId })
      .andWhere('o.created_at BETWEEN :start AND :end', { start: todayStart, end: todayEnd })
      .select('o.status', 'status')
      .addSelect('COUNT(o.id)', 'count')
      .groupBy('o.status')
      .getRawMany();

    orderStatusTodayRaw.forEach(({ status, count }) => {
      const lowerStatus = status.toLowerCase();
      if (lowerStatus === 'pending') sales_category_list.new += Number(count);
      else if (lowerStatus !== 'part-completed' && lowerStatus !== 'pending') sales_category_list.in_progress += Number(count);
    });

    const invoiceCompletedTodayRaw = await this.invoiceRepository
      .createQueryBuilder('inv')
      .leftJoin('inv.order', 'o')
      .where('o.storeId = :id', { id: storeId })
      .andWhere('inv.status = :status', { status: 'delivered' })
      .andWhere('inv.created_at BETWEEN :start AND :end', { start: todayStart, end: todayEnd })
      .select('COUNT(inv.id)', 'count')
      .getRawOne();

    sales_category_list.completed += Number(invoiceCompletedTodayRaw?.count || 0);

    let order_status_list: { type: string; data: { x: string; y: number }[] }[] = [];

    if (start && end) {
      const invoiceRaw = await applyDateRange(
        this.invoiceRepository
          .createQueryBuilder('inv')
          .leftJoin('inv.order', 'o')
          .where('o.storeId = :id', { id: storeId }),
        'inv.created_at',
      )
        .select(`DATE_TRUNC('${groupBy}', inv.created_at) AS date`)
        .addSelect('inv.type', 'type')
        .addSelect('COUNT(inv.id)', 'count')
        .groupBy('date')
        .addGroupBy('inv.type')
        .orderBy('date', 'ASC')
        .getRawMany();

      const completedInvoiceRaw = await applyDateRange(
        this.invoiceRepository
          .createQueryBuilder('inv')
          .leftJoin('inv.order', 'o')
          .where('o.storeId = :id', { id: storeId })
          .andWhere('inv.status = :status', { status: 'delivered' }),
        'inv.created_at',
      )
        .select(`DATE_TRUNC('${groupBy}', inv.created_at) AS date`)
        .addSelect('COUNT(inv.id)', 'count')
        .groupBy('date')
        .orderBy('date', 'ASC')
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

      order_status_list = Array.from(statusMap.entries()).map(([type, map]) => ({
        type,
        data: dateList.map(d => ({ x: d, y: map.get(d) || 0 })),
      }));
    }

    const bestSellingRaw = await this.orderItemRepository
      .createQueryBuilder('oi')
      .leftJoin('oi.product', 'p')
      .leftJoin('oi.order', 'o')
      .where('p.storeId = :id', { id: storeId })
      .andWhere(start && end ? 'o.created_at BETWEEN :start AND :end' : 'TRUE', { start, end })
      .select('p.id', 'productId')
      .addSelect('oi.product_name', 'productName')
      .addSelect('SUM(oi.quantity - oi.cancelled_quantity - oi.returned_quantity)', 'quantitySold')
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
    params: CreateDashboardDto
  ): Promise<any> {

    const { start, end, groupBy } = params;

    const roleIds = user.roles.map(role =>
      typeof role === 'number' ? role : role.id
    );

    const isSuperAdmin =
      roleIds.includes(UserRole.SuperAdmin) || roleIds.includes(UserRole.SuperUser);
    const isSeller =
      roleIds.includes(UserRole.StoreAdmin) || roleIds.includes(UserRole.StoreUser);

    const startDate =
      start && !isNaN(Date.parse(start)) ? new Date(start) : undefined;
    const endDate =
      end && !isNaN(Date.parse(end)) ? new Date(end) : undefined;

    if (isSuperAdmin) {
      return this.getSuperAdminOverview(startDate, endDate, groupBy);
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


}
