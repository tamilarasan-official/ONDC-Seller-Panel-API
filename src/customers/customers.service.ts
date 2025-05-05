import { Injectable } from '@nestjs/common';
import { CreateCustomerDto } from './dto/create-customer.dto';
import { UpdateCustomerDto } from './dto/update-customer.dto';
import { InjectRepository } from '@nestjs/typeorm';
import { Customer } from './entities/customer.entity';
import { Repository } from 'typeorm';
import { ResponseDto } from 'src/shared/response.dto';

@Injectable()
export class CustomersService {
  
  constructor(
    @InjectRepository(Customer)
    private readonly customerRepository: Repository<Customer>,
  ) {}

  create(createCustomerDto: CreateCustomerDto) {
    return 'This action adds a new customer';
  }

  async findAll(page: number = 1, limit: number = 10) {
    const [results, total] = await this.customerRepository.findAndCount({
      relations: [
        'billing_address',
        'shipping_address',
      ],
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
      relations: [
        'billing_address',
        'shipping_address',
      ],
    });

    if (!customer) {
      return new ResponseDto(false, 'Customer not found', 404);
    }

    const { orders, ...formattedResult } = customer;


    return new ResponseDto(true, 'Customer retrieved successfully', 200, formattedResult);
  }

  update(id: number, updateCustomerDto: UpdateCustomerDto) {
    return `This action updates a #${id} customer`;
  }

  remove(id: number) {
    return `This action removes a #${id} customer`;
  }
}
