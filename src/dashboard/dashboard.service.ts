import { ForbiddenException, Injectable } from '@nestjs/common';
import { DashboardOverviewDto } from './dto/create-dashboard.dto';
import { UpdateDashboardDto } from './dto/update-dashboard.dto';
import { Between, In, LessThanOrEqual, MoreThan, MoreThanOrEqual, Repository } from 'typeorm';
import { Store } from 'src/stores/entities/store.entity';
import { InjectRepository } from '@nestjs/typeorm';
import { Order } from 'src/orders/entities/order.entity';
import { Customer } from 'src/customers/entities/customer.entity';
import { Product } from 'src/products/entities/product.entity';
import { OrderItem } from 'src/orders/entities/order-item.entity';
import { Invoice } from 'src/invoices/entities/invoice.entity';
import { log } from 'console';
import { generateDateList, generateDateRange } from 'src/shared/utils/util';
import { Role } from 'src/config/constants';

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

  // async getSuperAdminOverview(
  //   startDate?: Date,
  //   endDate?: Date
  // ): Promise<{
  //   dataset: {
  //     summary: {
  //       new_seller: number;
  //       total_sellers: number;
  //       total_orders: number;
  //       total_customers: number;
  //     };
  //     new_seller_last_30days: { x: string; y: number }[];
  //     total_seller_last_30days: { x: string; y: number }[];
  //     sales_last_7days: { x: string; y: number }[];
  //   };
  // }> {
  //   const now = new Date();

  //   const start = startDate ? new Date(startDate) : new Date(now);
  //   const end = endDate ? new Date(endDate) : new Date(now);

  //   start.setHours(0, 0, 0, 0);
  //   end.setHours(23, 59, 59, 999);

  //   const [total_sellers, total_orders, total_customers] = await Promise.all([
  //     this.storeRepository.count(),
  //     this.orderRepository.count(),
  //     this.customerRepository.count(),
  //   ]);

  //   const new_seller = await this.storeRepository.count({
  //     where: {
  //       created_at: Between(start, end),
  //     },
  //   });

  //   function generateDateList(from: Date, to: Date): string[] {
  //     const list: string[] = [];
  //     const current = new Date(from);
  //     while (current <= to) {
  //       list.push(current.toISOString().split('T')[0]);
  //       current.setDate(current.getDate() + 1);
  //     }
  //     return list;
  //   }

  //   const dateList = generateDateList(start, end);

  //   const newSellerCounts: number[] = [];
  //   for (const d of dateList) {
  //     const dayStart = new Date(d);
  //     dayStart.setHours(0, 0, 0, 0);
  //     const dayEnd = new Date(d);
  //     dayEnd.setHours(23, 59, 59, 999);

  //     const count = await this.storeRepository.count({
  //       where: {
  //         created_at: Between(dayStart, dayEnd),
  //       },
  //     });
  //     newSellerCounts.push(count);
  //   }

  //   const totalSellerCounts: number[] = [];
  //   for (const d of dateList) {
  //     const dayEnd = new Date(d);
  //     dayEnd.setHours(23, 59, 59, 999);

  //     const count = await this.storeRepository.count({
  //       where: {
  //         created_at: LessThanOrEqual(dayEnd),
  //       },
  //     });
  //     totalSellerCounts.push(count);
  //   }

  //   const salesCounts: number[] = [];
  //   for (const d of dateList.slice(-7)) { 
  //     const dayStart = new Date(d);
  //     dayStart.setHours(0, 0, 0, 0);
  //     const dayEnd = new Date(d);
  //     dayEnd.setHours(23, 59, 59, 999);

  //     const raw = await this.orderRepository
  //       .createQueryBuilder('order')
  //       .select('SUM(order.total_amount)', 'sum')
  //       .where('order.created_at BETWEEN :start AND :end', { start: dayStart, end: dayEnd })
  //       .getRawOne();

  //     salesCounts.push(Number(raw?.sum || 0));
  //   }

  //   const formatXY = (counts: number[], dates: string[]): { x: string; y: number }[] => {
  //     return counts.map((y, i) => ({ x: dates[i], y }));
  //   };

  //   return {
  //     dataset: {
  //       summary: {
  //         new_seller,
  //         total_sellers,
  //         total_orders,
  //         total_customers,
  //       },
  //       new_seller_last_30days: formatXY(newSellerCounts, dateList),
  //       total_seller_last_30days: formatXY(totalSellerCounts, dateList),
  //       sales_last_7days: formatXY(salesCounts, dateList.slice(-7)),
  //     },
  //   };
  // }

  async getSuperAdminOverview(
    startDate?: Date,
    endDate?: Date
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
        sales_last_7days: { x: string; y: number }[];
      }
    };
  }> {
    const now = new Date();

    const start = startDate ? new Date(startDate) : new Date(now);
    const end = endDate ? new Date(endDate) : new Date(now);

    start.setHours(0, 0, 0, 0);
    end.setHours(23, 59, 59, 999);

    const [total_sellers, total_orders, total_customers] = await Promise.all([
      this.storeRepository.count({
        where: {
          status: In(['active', 'inactive']),
        },
      }),
      this.orderRepository.count(),
      this.customerRepository.count(),
    ]);

    const new_seller = await this.storeRepository.count({
      where: {
        status: 'pending',
        created_at: Between(start, end),
      },
    });

    const dateList = generateDateList(start, end);

    const newSellerCounts: number[] = [];
    for (const d of dateList) {
      const dayStart = new Date(d);
      dayStart.setHours(0, 0, 0, 0);
      const dayEnd = new Date(d);
      dayEnd.setHours(23, 59, 59, 999);

      const count = await this.storeRepository.count({
        where: {
          status: 'pending',
          created_at: Between(dayStart, dayEnd),
        },
      });

      newSellerCounts.push(count);
    }

    const totalSellerCounts: number[] = [];
    for (const d of dateList) {
      const dayEnd = new Date(d);
      dayEnd.setHours(23, 59, 59, 999);

      const count = await this.storeRepository.count({
        where: {
          status: In(['active', 'inactive']),
          created_at: LessThanOrEqual(dayEnd),
        },
      });

      totalSellerCounts.push(count);
    }

    const salesCounts: number[] = [];
    for (const d of dateList.slice(-7)) {
      const dayStart = new Date(d);
      dayStart.setHours(0, 0, 0, 0);
      const dayEnd = new Date(d);
      dayEnd.setHours(23, 59, 59, 999);

      const raw = await this.orderRepository
        .createQueryBuilder('order')
        .select('SUM(order.total_amount)', 'sum')
        .where('order.created_at BETWEEN :start AND :end', { start: dayStart, end: dayEnd })
        .getRawOne();

      salesCounts.push(Number(raw?.sum || 0));
    }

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
          sales_last_7days: formatXY(salesCounts, dateList.slice(-7)),
        },
      }
    };
  }

  async getSellerOverview(
    user: any,
    dateRange?: { start?: Date; end?: Date },
    groupBy: 'day' | 'month' | 'year' = 'day',
  ): Promise<any> {
    const storeId = user.stores[0];
    const { start, end } = dateRange || {};

    const dateList = start && end ? generateDateRange(start, end, groupBy) : [];

    const sku_count = await this.productRepository.count({
      where: { store: { id: storeId } },
    });

    const totalOrdersQuery = this.storeRepository
      .createQueryBuilder('store')
      .leftJoin('store.orders', 'o')
      .where('store.id = :id', { id: storeId });

    if (start && end) {
      totalOrdersQuery.andWhere('o.created_at BETWEEN :start AND :end', { start, end });
    }

    const totalOrdersRaw = await totalOrdersQuery
      .select('COUNT(o.id)', 'totalOrders')
      .getRawOne();
    const total_orders = Number(totalOrdersRaw?.totalOrders) || 0;

    const totalCustomersQuery = this.storeRepository
      .createQueryBuilder('store')
      .leftJoin('store.orders', 'o')
      .leftJoin('o.customer', 'c')
      .where('store.id = :id', { id: storeId });

    if (start && end) {
      totalCustomersQuery.andWhere('o.created_at BETWEEN :start AND :end', { start, end });
    }

    const totalCustomersRaw = await totalCustomersQuery
      .select('COUNT(DISTINCT c.id)', 'totalCustomers')
      .getRawOne();
    const total_customers = Number(totalCustomersRaw?.totalCustomers) || 0;

    const salesQuery = this.storeRepository
      .createQueryBuilder('store')
      .leftJoin('store.orders', 'o')
      .where('store.id = :id', { id: storeId });

    if (start && end) {
      salesQuery.andWhere('o.created_at BETWEEN :start AND :end', { start, end });
    }

    const totalSalesRaw = await salesQuery
      .select('SUM(o.total_amount)', 'totalSales')
      .getRawOne();
    const total_sales_value = Number(totalSalesRaw?.totalSales) || 0;

    let sales_over_time: { x: string; y: number }[] = [];

    if (start && end) {
      const salesOverTimeRaw = await salesQuery
        .select(`DATE_TRUNC('${groupBy}', o.created_at)`, 'date')
        .addSelect('SUM(o.total_amount)', 'total')
        .groupBy('date')
        .orderBy('date', 'ASC')
        .getRawMany();

      const salesMap = new Map(
        salesOverTimeRaw.map((r) => [
          (r.date as Date).toISOString().split('T')[0].substring(
            0,
            groupBy === 'year' ? 4 : groupBy === 'month' ? 7 : 10
          ),
          Number(r.total),
        ]),
      );

      sales_over_time = dateList.map((d) => ({
        x: d,
        y: salesMap.get(d) || 0,
      }));
    }

    const invoiceCategoryQuery = this.invoiceRepository
      .createQueryBuilder('inv')
      .leftJoin('inv.order', 'o')
      .where('o.storeId = :id', { id: storeId });

    if (start && end) {
      invoiceCategoryQuery.andWhere('inv.created_at BETWEEN :start AND :end', { start, end });
    }

    const invoiceCategoryRaw = await invoiceCategoryQuery
      .select('inv.type', 'type')
      .addSelect('COUNT(inv.id)', 'count')
      .groupBy('inv.type')
      .getRawMany();

    const sales_category_list: Record<string, number> = {
      new: 0,
      completed: 0,
      in_progress: 0,
    };

    invoiceCategoryRaw.forEach((r) => {
      const type = (r.type as string).toLowerCase();
      if (type === 'pending') {
        sales_category_list['new'] += Number(r.count);
      } else if (type === 'part-completed') {
        sales_category_list['completed'] += Number(r.count);
      } else {
        sales_category_list['in_progress'] += Number(r.count);
      }
    });

    const invoiceQuery = this.invoiceRepository
      .createQueryBuilder('inv')
      .leftJoin('inv.order', 'o')
      .where('o.storeId = :id', { id: storeId });

    if (start && end) {
      invoiceQuery.andWhere('inv.created_at BETWEEN :start AND :end', { start, end });
    }

    const invoiceRaw = await invoiceQuery
      .select(`DATE_TRUNC('${groupBy}', inv.created_at)`, 'date')
      .addSelect('inv.type', 'type')
      .addSelect('COUNT(inv.id)', 'count')
      .groupBy('date')
      .addGroupBy('inv.type')
      .orderBy('date', 'ASC')
      .getRawMany();

    const statusMap = new Map<string, Map<string, number>>();
    for (const r of invoiceRaw) {
      const d = (r.date as Date).toISOString().split('T')[0].substring(
        0,
        groupBy === 'year' ? 4 : groupBy === 'month' ? 7 : 10
      );
      const st = (r.type as string)?.toLowerCase() || 'unknown';
      if (!statusMap.has(st)) statusMap.set(st, new Map());
      statusMap.get(st)!.set(d, Number(r.count));
    }

    const order_status_list = Array.from(statusMap.entries()).map(([type, dm]) => ({
      type,
      data: dateList.map((d) => ({ x: d, y: dm.get(d) || 0 })),
    }));

    const bestSellingQ = this.orderItemRepository
      .createQueryBuilder('oi')
      .leftJoin('oi.product', 'p')
      .leftJoin('oi.order', 'o')
      .where('p.storeId = :id', { id: storeId });

    if (start && end) {
      bestSellingQ.andWhere('o.created_at BETWEEN :start AND :end', { start, end });
    }

    const bestSellingRaw = await bestSellingQ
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

  // async getDashboardOverview(
  //   user: any,
  //   params: DashboardOverviewDto
  // ): Promise<any> {
  //   const { start, end, groupBy = 'day' } = params;

  //   const isSuperAdmin = user.roles.some(r => [1, 2].includes(r));
  //   const isSeller = user.roles.some(r => [3, 4].includes(r));

  //   const startDate = start && !isNaN(Date.parse(start)) ? new Date(start) : undefined;
  //   const endDate = end && !isNaN(Date.parse(end)) ? new Date(end) : undefined;

  //   if (isSuperAdmin) {
  //     return this.getSuperAdminOverview(startDate, endDate);
  //   }

  //   if (isSeller) {
  //     if (!user.stores?.length) {
  //       throw new ForbiddenException('Seller does not belong to any store');
  //     }
  //     const dateRange = startDate && endDate ? { start: startDate, end: endDate } : undefined;
  //     return this.getSellerOverview(user, dateRange, groupBy);
  //   }

  //   throw new ForbiddenException('User does not have access to dashboard data');
  // }

  async getDashboardOverview(
    user: any,
    params: DashboardOverviewDto
  ): Promise<any> {
    const { start, end, groupBy = 'day' } = params;

    const roleIds = user.roles.map(role =>
      typeof role === 'number' ? role : role.id
    );

    const isSuperAdmin =
      roleIds.includes(Role.SuperAdmin) || roleIds.includes(Role.SuperUser);
    const isSeller =
      roleIds.includes(Role.StoreAdmin) || roleIds.includes(Role.StoreUser);

    const startDate =
      start && !isNaN(Date.parse(start)) ? new Date(start) : undefined;
    const endDate =
      end && !isNaN(Date.parse(end)) ? new Date(end) : undefined;

    if (isSuperAdmin) {
      return this.getSuperAdminOverview(startDate, endDate);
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
