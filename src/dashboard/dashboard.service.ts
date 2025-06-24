import { Injectable } from '@nestjs/common';
import { CreateDashboardDto } from './dto/create-dashboard.dto';
import { UpdateDashboardDto } from './dto/update-dashboard.dto';
import { Between, LessThanOrEqual, MoreThan, MoreThanOrEqual, Repository } from 'typeorm';
import { Store } from 'src/stores/entities/store.entity';
import { InjectRepository } from '@nestjs/typeorm';
import { Order } from 'src/orders/entities/order.entity';
import { Customer } from 'src/customers/entities/customer.entity';
import { Product } from 'src/products/entities/product.entity';
import { OrderItem } from 'src/orders/entities/order-item.entity';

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
    private orderItemRepository: Repository<OrderItem>
  ) { }
  create(createDashboardDto: CreateDashboardDto) {
    return 'This action adds a new dashboard';
  }

  async getSellersOverview(
    page?: number,
    limit?: number,
    salesFromDate?: Date,
    salesToDate?: Date,
    sellersFromDate?: Date,
    sellersToDate?: Date,
  ): Promise<{
    totalSellers: number;
    totalOrders: number;
    totalSalesInDateRange: number;
    totalCustomers: number;
    recentSellers: Store[];
  }> {
    page = page || 1;
    limit = limit || 10;
    const skip = (page - 1) * limit;

    const [
      totalSellers,
      totalOrders,
      totalCustomers,
    ] = await Promise.all([
      this.storeRepository.count(),
      this.orderRepository.count(),
      this.customerRepository.count(),
    ]);

    const sellerConditions: any = {};
    if (sellersFromDate && sellersToDate) {
      sellerConditions.created_at = Between(sellersFromDate, sellersToDate);
    } else if (sellersFromDate) {
      sellerConditions.created_at = MoreThanOrEqual(sellersFromDate);
    } else if (sellersToDate) {
      sellerConditions.created_at = LessThanOrEqual(sellersToDate);
    }

    const recentSellers = await this.storeRepository.find({
      where: sellerConditions,
      take: limit,
      skip,
    });

    const query = this.orderRepository
      .createQueryBuilder('order')
      .select('SUM(order.total_amount)', 'sum');

    if (salesFromDate && salesToDate) {
      query.where('order.created_at BETWEEN :salesFromDate AND :salesToDate', {
        salesFromDate,
        salesToDate,
      });
    } else if (salesFromDate) {
      query.where('order.created_at >= :salesFromDate', { salesFromDate });
    } else if (salesToDate) {
      query.where('order.created_at <= :salesToDate', { salesToDate });
    }

    const raw = await query.getRawOne();
    const sum: string | null = raw?.sum ?? '0';

    return {
      totalSellers,
      totalOrders,
      totalSalesInDateRange: Number(sum) || 0,
      totalCustomers,
      recentSellers,
    };
  }

  // async getDashboardOverview(
  //   user: any,
  //   startDate?: Date,
  //   endDate?: Date
  // ): Promise<{
  //   skuCount: number;
  //   totalCustomers: number;
  //   totalSalesValue: number;
  //   totalOrders: number;
  //   orderStatusList: Record<string, number>;
  // }> {

  //   const storeId = user.stores[0];

  //   const skuCountPromise = this.productRepository.count({
  //   where: { store: { id: storeId } },
  //   });

  //   const totalOrdersPromise = this.storeRepository
  //     .createQueryBuilder('store')
  //     .leftJoin('store.orders', 'order')
  //     .where('store.id = :storeId', { storeId })
  //     .select('COUNT(order.id)', 'totalOrders')
  //     .getRawOne();

  //   const totalCustomersPromise = this.storeRepository
  //     .createQueryBuilder('store')
  //     .leftJoin('store.orders', 'order')
  //     .leftJoin('order.customer', 'customer')
  //     .where('store.id = :storeId', { storeId })
  //     .select('COUNT(DISTINCT customer.id)', 'totalCustomers')
  //     .getRawOne();

  //   const totalSalesQuery = this.storeRepository
  //     .createQueryBuilder('store')
  //     .leftJoin('store.orders', 'order')
  //     .where('store.id = :storeId', { storeId });

  //   if (startDate && endDate) {
  //     totalSalesQuery.andWhere('order.created_at BETWEEN :startDate AND :endDate', {
  //       startDate,
  //       endDate,
  //     });
  //   }

  //   totalSalesQuery.select('SUM(order.total_amount)', 'totalSales');
  //   const totalSalesPromise = totalSalesQuery.getRawOne();

  //   // 📦 Get order status list (grouped count) by date filter
  //   const orderStatusQuery = this.storeRepository
  //     .createQueryBuilder('store')
  //     .leftJoin('store.orders', 'order')
  //     .where('store.id = :storeId', { storeId });

  //   if (startDate && endDate) {
  //     orderStatusQuery.andWhere('order.created_at BETWEEN :start AND :end', {
  //       start: startDate,
  //       end: endDate,
  //     });
  //   }

  //   orderStatusQuery
  //     .select('order.status', 'status')
  //     .addSelect('COUNT(order.id)', 'count')
  //     .groupBy('order.status');

  //   const orderStatusRaw = await orderStatusQuery.getRawMany();

  //   const [
  //     skuCount,
  //     totalOrdersRaw,
  //     totalCustomersRaw,
  //     totalSalesRaw,
  //   ] = await Promise.all([
  //     skuCountPromise,
  //     totalOrdersPromise,
  //     totalCustomersPromise,
  //     totalSalesPromise,
  //   ]);

  //   const orderStatusList: Record<string, number> = {};
  //   for (const row of orderStatusRaw) {
  //     orderStatusList[row.status?.toLowerCase()] = Number(row.count) || 0;
  //   }

  //   return {
  //     skuCount,
  //     totalCustomers: Number(totalCustomersRaw?.totalCustomers) || 0,
  //     totalSalesValue: Number(totalSalesRaw?.totalSales) || 0,
  //     totalOrders: Number(totalOrdersRaw?.totalOrders) || 0,
  //     orderStatusList,
  //   };
  // }

  async getDashboardOverview(
  user: any,
  startDate?: Date,
  endDate?: Date
): Promise<{
  skuCount: number;
  totalCustomers: number;
  totalSalesValue: number;
  totalOrders: number;
  orderStatusList: Record<string, number>;
  bestSellingProducts: {
    productId: number;
    productName: string;
    totalSold: number;
  }[];
}> {
  const storeId = user.stores[0]; // Assumes user has at least one store

  // SKU Count
  const skuCountPromise = this.productRepository.count({
    where: { store: { id: storeId } },
  });

  // Total Orders
  const totalOrdersPromise = this.storeRepository
    .createQueryBuilder('store')
    .leftJoin('store.orders', 'order')
    .where('store.id = :storeId', { storeId })
    .select('COUNT(order.id)', 'totalOrders')
    .getRawOne();

  // Total Customers
  const totalCustomersPromise = this.storeRepository
    .createQueryBuilder('store')
    .leftJoin('store.orders', 'order')
    .leftJoin('order.customer', 'customer')
    .where('store.id = :storeId', { storeId })
    .select('COUNT(DISTINCT customer.id)', 'totalCustomers')
    .getRawOne();

  // Total Sales Value (filtered by date)
  const totalSalesQuery = this.storeRepository
    .createQueryBuilder('store')
    .leftJoin('store.orders', 'order')
    .where('store.id = :storeId', { storeId });

  if (startDate && endDate) {
    totalSalesQuery.andWhere('order.created_at BETWEEN :startDate AND :endDate', {
      startDate,
      endDate,
    });
  }

  totalSalesQuery.select('SUM(order.total_amount)', 'totalSales');
  const totalSalesPromise = totalSalesQuery.getRawOne();

  // Order Status List (count by status)
  const orderStatusQuery = this.storeRepository
    .createQueryBuilder('store')
    .leftJoin('store.orders', 'order')
    .where('store.id = :storeId', { storeId });

  if (startDate && endDate) {
    orderStatusQuery.andWhere('order.created_at BETWEEN :start AND :end', {
      start: startDate,
      end: endDate,
    });
  }

  orderStatusQuery
    .select('order.status', 'status')
    .addSelect('COUNT(order.id)', 'count')
    .groupBy('order.status');

  const orderStatusRaw = await orderStatusQuery.getRawMany();

  // Best-Selling Products
  const bestSellingProductsPromise = this.orderItemRepository
    .createQueryBuilder('orderItem')
    .leftJoin('orderItem.product', 'product')
    .leftJoin('orderItem.order', 'order')
    .where('product.storeId = :storeId', { storeId })
    .andWhere(startDate && endDate ? 'order.created_at BETWEEN :start AND :end' : '1=1', {
      start: startDate,
      end: endDate,
    })
    .select('product.id', 'productId')
    .addSelect('product.name', 'productName')
    .addSelect('SUM(orderItem.quantity)', 'totalSold')
    .groupBy('product.id')
    .addGroupBy('product.name')
    .orderBy('totalSold', 'DESC')
    .limit(5)
    .getRawMany();

  // Await all async queries
  const [
    skuCount,
    totalOrdersRaw,
    totalCustomersRaw,
    totalSalesRaw,
    bestSellingProductsRaw,
  ] = await Promise.all([
    skuCountPromise,
    totalOrdersPromise,
    totalCustomersPromise,
    totalSalesPromise,
    bestSellingProductsPromise,
  ]);

  // Format order status counts
  const orderStatusList: Record<string, number> = {};
  for (const row of orderStatusRaw) {
    orderStatusList[row.status?.toLowerCase()] = Number(row.count) || 0;
  }

  return {
    skuCount,
    totalCustomers: Number(totalCustomersRaw?.totalCustomers) || 0,
    totalSalesValue: Number(totalSalesRaw?.totalSales) || 0,
    totalOrders: Number(totalOrdersRaw?.totalOrders) || 0,
    orderStatusList,
    bestSellingProducts: bestSellingProductsRaw.map((item) => ({
      productId: Number(item.productId),
      productName: item.productName,
      totalSold: Number(item.totalSold),
    })),
  };
}

  findOne(id: number) {
    return `This action returns a #${id} dashboard`;
  }

  update(id: number, updateDashboardDto: UpdateDashboardDto) {
    return `This action updates a #${id} dashboard`;
  }

  remove(id: number) {
    return `This action removes a #${id} dashboard`;
  }
}
