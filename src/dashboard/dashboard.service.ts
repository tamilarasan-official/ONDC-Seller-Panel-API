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
import { generateDateList, generateDateRange } from 'src/shared/utils/util';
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
    groupBy: 'day' | 'week' | 'month' = 'day'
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

    const dateList = generateDateRange(start, end, 'day');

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
    groupBy: 'day' | 'month' | 'year' = 'day',
  ): Promise<any> {
    const storeId = user.stores[0];
    let { start, end } = dateRange || {};

    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const todayEnd = new Date();
    todayEnd.setHours(23, 59, 59, 999);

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
    const total_orders = Number(totalOrdersRaw?.totalOrders || 0);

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
    const total_customers = Number(totalCustomersRaw?.totalCustomers || 0);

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
    const total_sales_value = Number(totalSalesRaw?.totalSales || 0);

    let sales_over_time: { x: string; y: number }[] = [];

    if (start && end) {
      const salesOverTimeRaw = await salesQuery
        .select(`DATE_TRUNC('${groupBy}', o.created_at) AS date`)
        .addSelect('SUM(o.total_amount)', 'total')
        .groupBy('date')
        .orderBy('date', 'ASC')
        .getRawMany();

      const salesMap = new Map<string, number>(
        salesOverTimeRaw.map((r) => [
          new Date(r.date).toISOString().slice(0, 10),
          Number(r.total),
        ])
      );

      sales_over_time = dateList.map((d) => ({
        x: d,
        y: salesMap.get(d) || 0,
      }));
    }

    const orderStatusRaw = await this.orderRepository
      .createQueryBuilder('o')
      .where('o.storeId = :id', { id: storeId })
      .andWhere('o.created_at BETWEEN :start AND :end', {
        start: todayStart,
        end: todayEnd,
      })
      .select('o.status', 'status')
      .addSelect('COUNT(o.id)', 'count')
      .groupBy('o.status')
      .getRawMany();

    const sales_category_list: Record<string, number> = {
      new: 0,
      completed: 0,
      in_progress: 0,
    };

    orderStatusRaw.forEach((r) => {
      const status = (r.status as string).toLowerCase();
      const count = Number(r.count);
      if (status === 'pending') {
        sales_category_list['new'] += count;
      } else if (status !== 'part-completed') {
        sales_category_list['in_progress'] += count;
      }
    });

    const invoiceCompletedRaw = await this.invoiceRepository
      .createQueryBuilder('inv')
      .leftJoin('inv.order', 'o')
      .where('o.storeId = :id', { id: storeId })
      .andWhere('inv.status = :status', { status: 'delivered' })
      .andWhere('inv.created_at BETWEEN :start AND :end', {
        start: todayStart,
        end: todayEnd,
      })
      .select('COUNT(inv.id)', 'count')
      .getRawOne();

    sales_category_list['completed'] += Number(invoiceCompletedRaw?.count || 0);

    const invoiceRawQuery = this.invoiceRepository
      .createQueryBuilder('inv')
      .leftJoin('inv.order', 'o')
      .where('o.storeId = :id', { id: storeId });

    if (start && end) {
      invoiceRawQuery.andWhere('inv.created_at BETWEEN :start AND :end', { start, end });
    }

    const invoiceRaw = await invoiceRawQuery
      .select(`DATE_TRUNC('${groupBy}', inv.created_at) AS date`)
      .addSelect('inv.type', 'type')
      .addSelect('COUNT(inv.id)', 'count')
      .groupBy('date')
      .addGroupBy('inv.type')
      .orderBy('date', 'ASC')
      .getRawMany();

    const completedInvoiceQuery = this.invoiceRepository
      .createQueryBuilder('inv')
      .leftJoin('inv.order', 'o')
      .where('o.storeId = :id', { id: storeId })
      .andWhere('inv.status = :status', { status: 'delivered' });

    if (start && end) {
      completedInvoiceQuery.andWhere('inv.created_at BETWEEN :start AND :end', { start, end });
    }

    const completedInvoiceRaw = await completedInvoiceQuery
      .select(`DATE_TRUNC('${groupBy}', inv.created_at) AS date`)
      .addSelect('COUNT(inv.id)', 'count')
      .groupBy('date')
      .orderBy('date', 'ASC')
      .getRawMany();

    const statusMap = new Map<string, Map<string, number>>();

    invoiceRaw.forEach((r) => {
      const dateObj = new Date(r.date);
      const year = dateObj.getUTCFullYear();
      const month = String(dateObj.getUTCMonth() + 1).padStart(2, '0');
      const day = String(dateObj.getUTCDate()).padStart(2, '0');
      const dateStr = `${year}-${month}-${day}`;

      const type = r.type.toLowerCase();
      if (!statusMap.has(type)) statusMap.set(type, new Map());
      statusMap.get(type)!.set(dateStr, Number(r.count));
    });

    completedInvoiceRaw.forEach((r) => {
      const dateObj = new Date(r.date);
      const year = dateObj.getUTCFullYear();
      const month = String(dateObj.getUTCMonth() + 1).padStart(2, '0');
      const day = String(dateObj.getUTCDate()).padStart(2, '0');
      const dateStr = `${year}-${month}-${day}`;

      const type = 'delivered';
      if (!statusMap.has(type)) statusMap.set(type, new Map());
      statusMap.get(type)!.set(dateStr, Number(r.count));
    });

    const order_status_list = Array.from(statusMap.entries())
      .map(([type, map]) => ({
        type,
        data: dateList.map((d) => ({
          x: d,
          y: map.get(d) || 0,
        })),
      }));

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
    
    const { start, end, groupBy = 'day' } = params;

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
