import { Injectable } from '@nestjs/common';
import { CreateDashboardDto } from './dto/create-dashboard.dto';
import { UpdateDashboardDto } from './dto/update-dashboard.dto';
import { Between, LessThanOrEqual, MoreThan, MoreThanOrEqual, Repository } from 'typeorm';
import { Store } from 'src/stores/entities/store.entity';
import { InjectRepository } from '@nestjs/typeorm';
import { Order } from 'src/orders/entities/order.entity';
import { Customer } from 'src/customers/entities/customer.entity';

@Injectable()
export class DashboardService {

  constructor(
    @InjectRepository(Store)
    private storeRepository: Repository<Store>,
    @InjectRepository(Order)
    private orderRepository: Repository<Order>,
    @InjectRepository(Customer)
    private customerRepository: Repository<Customer>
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
