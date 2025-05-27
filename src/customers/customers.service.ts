import { Injectable } from '@nestjs/common';
import { CreateCustomerDto } from './dto/create-customer.dto';
import { UpdateCustomerDto } from './dto/update-customer.dto';
import { InjectRepository } from '@nestjs/typeorm';
import { Customer } from './entities/customer.entity';
import { In, Repository } from 'typeorm';
import { ResponseDto } from 'src/shared/response.dto';
import { Store } from 'src/stores/entities/store.entity';

@Injectable()
export class CustomersService {
  constructor(
    @InjectRepository(Customer)
    private readonly customerRepository: Repository<Customer>,
    @InjectRepository(Store)
    private readonly storeRepository: Repository<Store>,
  ) {}

  create(createCustomerDto: CreateCustomerDto) {
    return 'This action adds a new customer';
  }

  async findAll(page: number = 1, limit: number = 10, user?: any) {
    const where: any = {};

    let customerWhere: any = {};

    if (
      user &&
      user.roles &&
      user.store_ids &&
      user.roles.some((r) => r === 3 || r === 4)
    ) {
      where.id = In(user.store_ids);

      const stores = await this.storeRepository.find({
        where,
        relations: ['orders', 'orders.customer'],
      });

      const customerIds = [
        ...new Set(
          stores
            .flatMap((store) => store.orders || [])
            .map((order) => order.customer?.id)
            .filter((id) => id !== undefined && id !== null),
        ),
      ];

      if (customerIds.length > 0) {
        customerWhere.id = In(customerIds);
      } else {
        return new ResponseDto(true, 'No customers found', 200, {
          customers: [],
          total: 0,
          page,
          limit,
          totalPages: 0,
        });
      }
    }

    const [results, total] = await this.customerRepository.findAndCount({
      where: customerWhere,
      relations: ['billing_address', 'shipping_address'],
      skip: (page - 1) * limit,
      take: limit,
      order: {
        id: 'DESC',
      },
    });

    if (results.length === 0) {
      return new ResponseDto(false, 'No customers found', 404);
    }

    const formattedResult = results.map(({ orders, ...rest }) => rest);

    return new ResponseDto(true, 'Stores retrieved successfully', 200, {
      customers: formattedResult,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    });
  }

  async findOne(id: number) {
    const customer = await this.customerRepository.findOne({
      where: { id },
      relations: ['billing_address', 'shipping_address'],
    });

    if (!customer) {
      return new ResponseDto(false, 'Customer not found', 404);
    }

    const { orders, ...formattedResult } = customer;

    return new ResponseDto(
      true,
      'Customer retrieved successfully',
      200,
      formattedResult,
    );
  }

  update(id: number, updateCustomerDto: UpdateCustomerDto) {
    return `This action updates a #${id} customer`;
  }

  remove(id: number) {
    return `This action removes a #${id} customer`;
  }
}
