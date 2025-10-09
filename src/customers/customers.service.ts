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

    const customerWhere: any = {};

    if (
      user &&
      user.roles &&
      user.stores &&
      user.roles.some((r) => r === 3 || r === 4)
    ) {
      where.id = In(user.stores);

      // Use more efficient query to get customer IDs
      const customerIds = await this.customerRepository
        .createQueryBuilder('customer')
        .innerJoin('customer.orders', 'order')
        .innerJoin('order.store', 'store')
        .where('store.id IN (:...storeIds)', { storeIds: user.stores })
        .select('DISTINCT customer.id')
        .getRawMany()
        .then(rows => rows.map(row => row.customer_id));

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

    // Get all customers with their addresses (no pagination yet)
    const customersQuery = this.customerRepository
      .createQueryBuilder('customer')
      .leftJoinAndSelect('customer.billing_address', 'billing_address')
      .leftJoinAndSelect('customer.shipping_address', 'shipping_address');

    if (Object.keys(customerWhere).length > 0) {
      customersQuery.where(customerWhere);
    }

    const allCustomers = await customersQuery
      .orderBy('customer.created_at', 'DESC')
      .getMany();

    if (allCustomers.length === 0) {
      return new ResponseDto(true, 'No customers found', 200, {
        customers: [],
        total: 0,
        page,
        limit,
        totalPages: 0,
      });
    }

    // Group customers by phone number and merge their addresses
    const customerGroups = new Map<string, any>();

    allCustomers.forEach((customer) => {
      const key = customer.phone;
      
      if (customerGroups.has(key)) {
        const existing = customerGroups.get(key);
        
        // Merge billing addresses (avoid duplicates)
        const existingBillingIds = existing.billing_address.map(addr => addr.id);
        const newBillingAddresses = customer.billing_address.filter(addr => !existingBillingIds.includes(addr.id));
        existing.billing_address.push(...newBillingAddresses);
        
        // Merge shipping addresses (avoid duplicates)
        const existingShippingIds = existing.shipping_address.map(addr => addr.id);
        const newShippingAddresses = customer.shipping_address.filter(addr => !existingShippingIds.includes(addr.id));
        existing.shipping_address.push(...newShippingAddresses);
        
        // Use the most recent customer name and email
        if (customer.created_at > existing.created_at) {
          existing.name = customer.name;
          existing.email = customer.email;
          existing.created_at = customer.created_at;
        }
      } else {
        customerGroups.set(key, {
          name: customer.name,
          email: customer.email,
          phone: customer.phone,
          billing_address: [...customer.billing_address],
          shipping_address: [...customer.shipping_address],
          created_at: customer.created_at
        });
      }
    });

    // Convert map to array and apply pagination
    const groupedCustomers = Array.from(customerGroups.values());
    const total = groupedCustomers.length;
    
    // Apply pagination to grouped results
    const startIndex = (page - 1) * limit;
    const endIndex = startIndex + limit;
    const paginatedCustomers = groupedCustomers.slice(startIndex, endIndex);

    // Format results with only required fields (remove created_at)
    const formattedResult = paginatedCustomers.map((customer) => {
      return {
        name: customer.name,
        email: customer.email,
        phone: customer.phone,
        billing_address: customer.billing_address,
        shipping_address: customer.shipping_address
      };
    });

    return new ResponseDto(true, 'Customers retrieved successfully', 200, {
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
