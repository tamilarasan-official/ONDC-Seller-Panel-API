import { ForbiddenException, Injectable } from '@nestjs/common';
import { CreateDashboardDto } from './dto/create-dashboard.dto';
import { Between, In, Repository } from 'typeorm';
import { Store } from 'src/stores/entities/store.entity';
import { InjectRepository } from '@nestjs/typeorm';
import { Order } from 'src/orders/entities/order.entity';
import { Customer } from 'src/customers/entities/customer.entity';
import { Product } from 'src/products/entities/product.entity';
import { OrderItem } from 'src/orders/entities/order-item.entity';
import { Invoice } from 'src/invoices/entities/invoice.entity';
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
    private invoiceRepository: Repository<Invoice>,
  ) {}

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

  // async getSellerOverview(
  //   user: any,
  //   dateRange?: { start?: Date; end?: Date },
  //   groupBy: 'day' | 'week' | 'month' | 'year' = 'day',
  // ): Promise<any> {
  //   const storeId = user.stores[0];

  //   // let start: Date | undefined = dateRange?.start ? new Date(dateRange.start) : undefined;
  //   // let end: Date | undefined = dateRange?.end ? new Date(dateRange.end) : undefined;
  //   const nowDate = new Date();

  //   const start = dateRange?.start
  //     ? new Date(`${dateRange?.start.toISOString().split('T')[0]}T00:00:00Z`)
  //     : new Date(`${nowDate.toISOString().split('T')[0]}T00:00:00Z`);
  //   const end = dateRange?.end
  //     ? new Date(`${dateRange?.end.toISOString().split('T')[0]}T23:59:59Z`)
  //     : new Date(`${nowDate.toISOString().split('T')[0]}T23:59:59Z`);

  //   const generateDateList = (start: Date, end: Date, groupBy: string): string[] => {
  //     const dates: string[] = [];
  //     let current = new Date(start);
  //     while (current <= end) {
  //       if (groupBy === 'day') {
  //         dates.push(formatDateKey(current));
  //         current.setDate(current.getDate() + 1);
  //       } else if (groupBy === 'week') {
  //         dates.push(formatDateKey(current));
  //         current.setDate(current.getDate() + 7);
  //       } else if (groupBy === 'month') {
  //         dates.push(formatDateKey(current));
  //         current.setMonth(current.getMonth() + 1);
  //       } else if (groupBy === 'year') {
  //         dates.push(formatDateKey(current));
  //         current.setFullYear(current.getFullYear() + 1);
  //       }
  //     }
  //     return dates;
  //   };

  //   const formatDateKey = (d: Date) => {
  //     const ist = new Date(d.toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }));
  //     if (groupBy === 'day') {
  //       return `${ist.getFullYear()}-${String(ist.getMonth() + 1).padStart(2, '0')}-${String(ist.getDate()).padStart(2, '0')}`;
  //     } else if (groupBy === 'week') {
  //       const day = ist.getDay();
  //       const diff = day === 0 ? -6 : 1 - day;
  //       ist.setDate(ist.getDate() + diff);
  //       return `${ist.getFullYear()}-${String(ist.getMonth() + 1).padStart(2, '0')}-${String(ist.getDate()).padStart(2, '0')}`;
  //     } else if (groupBy === 'month') {
  //       return `${ist.getFullYear()}-${String(ist.getMonth() + 1).padStart(2, '0')}`;
  //     } else {
  //       return `${ist.getFullYear()}`;
  //     }
  //   };

  //   const dateList = start && end ? generateDateList(start, end, groupBy) : [];

  //   const applyDateRange = (query: any, alias = 'created_at') => {
  //     if (start && end) {
  //       query.andWhere(`${alias} BETWEEN :start AND :end`, { start, end });
  //     }
  //     return query;
  //   };

  //   const sku_count = await this.productRepository.count({
  //     where: { store: { id: storeId } },
  //   });

  //   const totalOrdersRaw = await applyDateRange(
  //     this.storeRepository
  //       .createQueryBuilder('store')
  //       .leftJoin('store.orders', 'o')
  //       .where('store.id = :id', { id: storeId }),
  //     'o.created_at',
  //   )
  //     .select('COUNT(o.id)', 'totalOrders')
  //     .getRawOne();

  //   const totalCustomersRaw = await applyDateRange(
  //     this.storeRepository
  //       .createQueryBuilder('store')
  //       .leftJoin('store.orders', 'o')
  //       .leftJoin('o.customer', 'c')
  //       .where('store.id = :id', { id: storeId }),
  //     'o.created_at',
  //   )
  //     .select('COUNT(DISTINCT c.id)', 'totalCustomers')
  //     .getRawOne();

  //   const totalSalesRaw = await applyDateRange(
  //     this.storeRepository
  //       .createQueryBuilder('store')
  //       .leftJoin('store.orders', 'o')
  //       .where('store.id = :id', { id: storeId }),
  //     'o.created_at',
  //   )
  //     .select('SUM(o.total_amount)', 'totalSales')
  //     .getRawOne();

  //   const total_orders = Number(totalOrdersRaw?.totalOrders || 0);
  //   const total_customers = Number(totalCustomersRaw?.totalCustomers || 0);
  //   const total_sales_value = Number(totalSalesRaw?.totalSales || 0);

  //   let sales_over_time: { x: string; y: number }[] = [];
  //   if (start && end) {
  //     const salesOverTimeRaw = await applyDateRange(
  //       this.storeRepository
  //         .createQueryBuilder('store')
  //         .leftJoin('store.orders', 'o')
  //         .where('store.id = :id', { id: storeId }),
  //       'o.created_at',
  //     )
  //       .select(`DATE_TRUNC('${groupBy}', o.created_at AT TIME ZONE 'Asia/Kolkata') AS date`)
  //       .addSelect('SUM(o.total_amount)', 'total')
  //       .groupBy('date')
  //       .orderBy('date', 'ASC')
  //       .getRawMany();

  //     const salesMap = new Map<string, number>();
  //     salesOverTimeRaw.forEach((r: any) => {
  //       const dateKey = formatDateKey(new Date(r.date));
  //       salesMap.set(dateKey, Number(r.total));
  //     });

  //     sales_over_time = dateList.map(d => ({
  //       x: d,
  //       y: salesMap.get(d) || 0,
  //     }));
  //   }

  //   const sales_category_list = { new: 0, completed: 0, in_progress: 0 };

  //   const now = new Date();
  //   const todayStart = new Date(new Date(now.toLocaleString('en-US', { timeZone: 'Asia/Kolkata' })).setHours(0, 0, 0, 0));
  //   const todayEnd = new Date(new Date(now.toLocaleString('en-US', { timeZone: 'Asia/Kolkata' })).setHours(23, 59, 59, 999));

  //   const orderStatusTodayRaw = await this.orderRepository
  //     .createQueryBuilder('o')
  //     .where('o.storeId = :id', { id: storeId })
  //     .andWhere('o.created_at BETWEEN :start AND :end', { start: todayStart, end: todayEnd })
  //     .select('o.status', 'status')
  //     .addSelect('COUNT(o.id)', 'count')
  //     .groupBy('o.status')
  //     .getRawMany();

  //   orderStatusTodayRaw.forEach(({ status, count }) => {
  //     const lowerStatus = status.toLowerCase();
  //     if (lowerStatus === 'pending') sales_category_list.new += Number(count);
  //     else if (lowerStatus !== 'completed' && lowerStatus !== 'pending' && lowerStatus !== 'cancelled') sales_category_list.in_progress += Number(count);
  //     else if (lowerStatus === 'completed') sales_category_list.completed += Number(count);
  //   });

  //   let order_status_list: { type: string; data: { x: string; y: number }[] }[] = [];

  //   if (start && end) {
  //     const invoiceRaw = await applyDateRange(
  //       this.invoiceRepository
  //         .createQueryBuilder('inv')
  //         .leftJoin('inv.order', 'o')
  //         .where('o.storeId = :id', { id: storeId }),
  //       'inv.created_at',
  //     )
  //       .select(`DATE_TRUNC('${groupBy}', inv.created_at AT TIME ZONE 'Asia/Kolkata') AS date`)
  //       .addSelect('inv.type', 'type')
  //       .addSelect('COUNT(inv.id)', 'count')
  //       .groupBy('date')
  //       .addGroupBy('inv.type')
  //       .orderBy('date', 'ASC')
  //       .getRawMany();

  //     const completedInvoiceRaw = await applyDateRange(
  //       this.invoiceRepository
  //         .createQueryBuilder('inv')
  //         .leftJoin('inv.order', 'o')
  //         .where('o.storeId = :id', { id: storeId })
  //         .andWhere('inv.status = :status', { status: 'delivered' }),
  //       'inv.created_at',
  //     )
  //       .select(`DATE_TRUNC('${groupBy}', inv.created_at AT TIME ZONE 'Asia/Kolkata') AS date`)
  //       .addSelect('COUNT(inv.id)', 'count')
  //       .groupBy('date')
  //       .orderBy('date', 'ASC')
  //       .getRawMany();

  //     const statusMap = new Map<string, Map<string, number>>();

  //     invoiceRaw.forEach((r: any) => {
  //       const dateStr = formatDateKey(new Date(r.date));
  //       const type = (r.type ?? 'delivered').toLowerCase();
  //       if (!statusMap.has(type)) statusMap.set(type, new Map());
  //       statusMap.get(type)!.set(dateStr, Number(r.count));
  //     });

  //     completedInvoiceRaw.forEach((r: any) => {
  //       const dateStr = formatDateKey(new Date(r.date));
  //       const type = 'delivered';
  //       if (!statusMap.has(type)) statusMap.set(type, new Map());
  //       statusMap.get(type)!.set(dateStr, Number(r.count));
  //     });

  //     order_status_list = Array.from(statusMap.entries()).map(([type, map]) => ({
  //       type,
  //       data: dateList.map(d => ({ x: d, y: map.get(d) || 0 })),
  //     }));
  //   }

  //   const bestSellingRaw = await this.orderItemRepository
  //     .createQueryBuilder('oi')
  //     .leftJoin('oi.product', 'p')
  //     .leftJoin('oi.order', 'o')
  //     .where('p.storeId = :id', { id: storeId })
  //     .andWhere(start && end ? 'o.created_at BETWEEN :start AND :end' : 'TRUE', { start, end })
  //     .select('p.id', 'productId')
  //     .addSelect('oi.product_name', 'productName')
  //     .addSelect('SUM(oi.quantity - oi.cancelled_quantity - oi.returned_quantity)', 'quantitySold')
  //     .groupBy('p.id')
  //     .addGroupBy('oi.product_name')
  //     .orderBy('"quantitySold"', 'DESC')
  //     .limit(10)
  //     .getRawMany();

  //   const best_selling_products = bestSellingRaw.map((r, i) => ({
  //     id: i,
  //     value: Number(r.quantitySold),
  //     label: r.productName,
  //   }));

  //   return {
  //     sku_count,
  //     total_orders,
  //     total_customers,
  //     total_sales_value,
  //     sales_over_time,
  //     sales_category_list,
  //     order_status_list,
  //     best_selling_products,
  //   };
  // }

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
      const salesOverTimeRaw = await applyDateRange(
        this.storeRepository
          .createQueryBuilder('store')
          .leftJoin('store.orders', 'o')
          .where('store.id IN (:...id)', { id: storeId }),
        'o.created_at',
      )
        .select(
          `DATE_TRUNC('${groupBy}', o.created_at AT TIME ZONE 'Asia/Kolkata') AS date`,
        )
        .addSelect('SUM(o.total_amount)', 'total')
        .groupBy('date')
        .orderBy('date', 'ASC')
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
      const invoiceRaw = await applyDateRange(
        this.invoiceRepository
          .createQueryBuilder('inv')
          .leftJoin('inv.order', 'o')
          .where('o.storeId IN (:...id)', { id: storeId }),
        'inv.created_at',
      )
        .select(
          `DATE_TRUNC('${groupBy}', inv.created_at AT TIME ZONE 'Asia/Kolkata') AS date`,
        )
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
          .where('o.storeId IN (:...id)', { id: storeId })
          .andWhere('inv.status = :status', { status: 'delivered' }),
        'inv.created_at',
      )
        .select(
          `DATE_TRUNC('${groupBy}', inv.created_at AT TIME ZONE 'Asia/Kolkata') AS date`,
        )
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
}
