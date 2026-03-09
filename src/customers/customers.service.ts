import { BadRequestException, Injectable } from '@nestjs/common';
import { CreateCustomerDto } from './dto/create-customer.dto';
import { UpdateCustomerDto } from './dto/update-customer.dto';
import { InjectRepository } from '@nestjs/typeorm';
import { Customer } from './entities/customer.entity';
import { In, Repository } from 'typeorm';
import { ResponseDto } from 'src/shared/response.dto';
import { Store } from 'src/stores/entities/store.entity';
import {
  CustomerBillingAddressResponseDto,
  CustomerListItemDto,
  CustomerShippingAddressResponseDto,
} from './dto/response/customer-response.dto';
import { CUSTOMER_OVERALL_ORDER_COUNT_ROLE_IDS } from '../config/constants';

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

  async findAll(
    page: number = 1,
    limit: number = 10,
    orgCode: string,
    user?: { roles?: number[] | { id: number }[]; stores?: number[] },
    filters?: { name?: string; email?: string; phone?: string },
  ) {
    const trimmedOrg = orgCode?.trim();
    if (!trimmedOrg) {
      throw new BadRequestException(
        'Organization code is required. Please include org-code header.',
      );
    }

    const roleIds: number[] = this.normalizeRoleIds(user?.roles);
    const storeIds: number[] = this.normalizeStoreIds(user?.stores);
    const useOverallOrderCount = roleIds.some((r) =>
      CUSTOMER_OVERALL_ORDER_COUNT_ROLE_IDS.includes(r),
    );
    const isStoreScoped =
      roleIds.some((r) => r === 3 || r === 4) &&
      !useOverallOrderCount &&
      storeIds.length > 0;

    if (
      roleIds.some((r) => r === 3 || r === 4) &&
      !useOverallOrderCount &&
      storeIds.length === 0
    ) {
      return new ResponseDto(true, 'No customers found', 200, {
        customers: [],
        total: 0,
        page,
        limit,
        totalPages: 0,
      });
    }

    const customerIdsQuery = this.customerRepository
      .createQueryBuilder('customer')
      .innerJoin('customer.orders', 'order')
      .innerJoin('order.store', 'store')
      .where('LOWER(store.organization_code) = LOWER(:orgCode)', {
        orgCode: trimmedOrg,
      });

    if (isStoreScoped) {
      customerIdsQuery.andWhere('store.id IN (:...storeIds)', { storeIds });
    }

    const rawRows = await customerIdsQuery
      .select('DISTINCT customer.id')
      .getRawMany();

    const customerIds = rawRows.map(
      (row) => row.customer_id ?? row.customer_Id ?? row.id,
    ).filter(Boolean);

    if (customerIds.length === 0) {
      return new ResponseDto(true, 'No customers found', 200, {
        customers: [],
        total: 0,
        page,
        limit,
        totalPages: 0,
      });
    }

    const customersQuery = this.customerRepository
      .createQueryBuilder('customer')
      .leftJoinAndSelect('customer.billing_address', 'billing_address')
      .leftJoinAndSelect('customer.shipping_address', 'shipping_address')
      .where('customer.id IN (:...customerIds)', { customerIds });

    if (filters?.name?.trim()) {
      customersQuery.andWhere('LOWER(customer.name) LIKE LOWER(:name)', {
        name: `%${filters.name.trim()}%`,
      });
    }
    if (filters?.email?.trim()) {
      customersQuery.andWhere('LOWER(customer.email) LIKE LOWER(:email)', {
        email: `%${filters.email.trim()}%`,
      });
    }
    if (filters?.phone?.trim()) {
      customersQuery.andWhere('customer.phone LIKE :phone', {
        phone: `%${filters.phone.trim()}%`,
      });
    }

    const allCustomers = await customersQuery
      .orderBy('customer.created_at', 'DESC')
      .getMany();

    const orderCountQb = this.customerRepository
      .createQueryBuilder('customer')
      .select('customer.id', 'customerId')
      .addSelect('COUNT(order.id)', 'orderCount')
      .where('customer.id IN (:...customerIds)', { customerIds });

    if (isStoreScoped && storeIds.length > 0) {
      orderCountQb
        .leftJoin(
          'customer.orders',
          'order',
          'order.storeId IN (:...storeIds)',
          { storeIds },
        );
    } else {
      orderCountQb.leftJoin('customer.orders', 'order');
    }

    const orderCountRows = await orderCountQb
      .groupBy('customer.id')
      .getRawMany();

    const orderCountByCustomerId = new Map<number, number>();
    for (const row of orderCountRows) {
      const id = row.customerId ?? row.customer_id;
      const count = row.orderCount ?? row.order_count;
      if (id != null) {
        orderCountByCustomerId.set(
          Number(id),
          typeof count === 'string' ? parseInt(count, 10) : Number(count),
        );
      }
    }

    const billing = (c: Customer) => c.billing_address ?? [];
    const shipping = (c: Customer) => c.shipping_address ?? [];

    const customerGroups = new Map<string, {
      id: number;
      name: string;
      email: string | null;
      phone: string;
      order_count: number;
      billing_address: CustomerBillingAddressResponseDto[];
      shipping_address: CustomerShippingAddressResponseDto[];
      created_at: Date;
    }>();

    for (const customer of allCustomers) {
      const key = customer.phone;
      const billingList = billing(customer);
      const shippingList = shipping(customer);
      const customerOrderCount = orderCountByCustomerId.get(customer.id) ?? 0;

      if (customerGroups.has(key)) {
        const existing = customerGroups.get(key)!;
        existing.order_count += customerOrderCount;
        const existingBillingIds = existing.billing_address.map((a) => a.id);
        existing.billing_address.push(
          ...billingList
            .filter((addr) => !existingBillingIds.includes(addr.id))
            .map((a) => this.toBillingAddressDto(a)),
        );
        const existingShippingIds = existing.shipping_address.map((a) => a.id);
        existing.shipping_address.push(
          ...shippingList
            .filter((addr) => !existingShippingIds.includes(addr.id))
            .map((a) => this.toShippingAddressDto(a)),
        );
        if (customer.created_at > existing.created_at) {
          existing.id = customer.id;
          existing.name = customer.name;
          existing.email = customer.email ?? null;
          existing.created_at = customer.created_at;
        }
      } else {
        customerGroups.set(key, {
          id: customer.id,
          name: customer.name,
          email: customer.email ?? null,
          phone: customer.phone,
          order_count: customerOrderCount,
          billing_address: billingList.map((a) => this.toBillingAddressDto(a)),
          shipping_address: shippingList.map((a) => this.toShippingAddressDto(a)),
          created_at: customer.created_at,
        });
      }
    }

    const groupedCustomers = Array.from(customerGroups.values());
    const total = groupedCustomers.length;
    const startIndex = (page - 1) * limit;
    const endIndex = startIndex + limit;
    const paginatedCustomers = groupedCustomers.slice(startIndex, endIndex);

    const customers: CustomerListItemDto[] = paginatedCustomers.map((c) => ({
      id: c.id,
      name: c.name,
      email: c.email,
      phone: c.phone,
      order_count: c.order_count,
      billing_address: c.billing_address,
      shipping_address: c.shipping_address,
    }));

    return new ResponseDto(true, 'Customers retrieved successfully', 200, {
      customers,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    });
  }

  private toBillingAddressDto(addr: {
    id: number;
    address1: string;
    address2: string;
    address3: string;
    city: string;
    state: string;
    pincode: string;
    gps?: string | null;
  }): CustomerBillingAddressResponseDto {
    return {
      id: addr.id,
      address1: addr.address1,
      address2: addr.address2 ?? '',
      address3: addr.address3 ?? '',
      city: addr.city,
      state: addr.state,
      pincode: addr.pincode,
      gps: addr.gps ?? '',
    };
  }

  private toShippingAddressDto(addr: {
    id: number;
    address1: string;
    address2: string;
    address3: string;
    city: string;
    state: string;
    pincode: string;
    gps?: string | null;
  }): CustomerShippingAddressResponseDto {
    return {
      id: addr.id,
      address1: addr.address1,
      address2: addr.address2 ?? '',
      address3: addr.address3 ?? '',
      city: addr.city,
      state: addr.state,
      pincode: addr.pincode,
      gps: addr.gps ?? '',
    };
  }

  private normalizeRoleIds(roles: number[] | { id: number }[] | undefined): number[] {
    if (!roles || !Array.isArray(roles)) return [];
    return roles.map((r) => (typeof r === 'number' ? r : (r as { id: number }).id)).filter((id) => id != null);
  }

  private normalizeStoreIds(stores: number[] | undefined): number[] {
    if (!stores || !Array.isArray(stores)) return [];
    return stores.filter((id): id is number => typeof id === 'number');
  }

  async findOne(
    id: number,
    orgCode: string,
    user?: { roles?: number[] | { id: number }[]; stores?: number[] },
  ) {
    const trimmedOrg = orgCode?.trim();
    if (!trimmedOrg) {
      throw new BadRequestException(
        'Organization code is required. Please include org-code header.',
      );
    }

    const roleIds = this.normalizeRoleIds(user?.roles);
    const storeIds = this.normalizeStoreIds(user?.stores);
    const useOverallOrderCount = roleIds.some((r) =>
      CUSTOMER_OVERALL_ORDER_COUNT_ROLE_IDS.includes(r),
    );
    const isStoreScoped =
      roleIds.some((r) => r === 3 || r === 4) &&
      !useOverallOrderCount &&
      storeIds.length > 0;

    if (
      roleIds.some((r) => r === 3 || r === 4) &&
      !useOverallOrderCount &&
      storeIds.length === 0
    ) {
      return new ResponseDto(false, 'Customer not found', 404);
    }

    const accessQuery = this.customerRepository
      .createQueryBuilder('customer')
      .innerJoin('customer.orders', 'order')
      .innerJoin('order.store', 'store')
      .where('customer.id = :id', { id })
      .andWhere('LOWER(store.organization_code) = LOWER(:orgCode)', {
        orgCode: trimmedOrg,
      });

    if (isStoreScoped) {
      accessQuery.andWhere('store.id IN (:...storeIds)', { storeIds });
    }

    const hasAccess = await accessQuery.select('customer.id').getRawOne();

    if (!hasAccess) {
      return new ResponseDto(false, 'Customer not found', 404);
    }

    const customer = await this.customerRepository.findOne({
      where: { id },
      relations: ['billing_address', 'shipping_address'],
    });

    if (!customer) {
      return new ResponseDto(false, 'Customer not found', 404);
    }

    const samePhoneInScopeQuery = this.customerRepository
      .createQueryBuilder('customer')
      .innerJoin('customer.orders', 'order')
      .innerJoin('order.store', 'store')
      .where('customer.phone = :phone', { phone: customer.phone })
      .andWhere('LOWER(store.organization_code) = LOWER(:orgCode)', {
        orgCode: trimmedOrg,
      });

    if (isStoreScoped) {
      samePhoneInScopeQuery.andWhere('store.id IN (:...storeIds)', {
        storeIds,
      });
    }

    const samePhoneRows = await samePhoneInScopeQuery
      .select('DISTINCT customer.id')
      .getRawMany();

    const customerIdsSamePhone = samePhoneRows
      .map((r) => r.customer_id ?? r.customer_Id ?? r.id)
      .filter((id): id is number => id != null);

    const idsForCount =
      customerIdsSamePhone.length > 0 ? customerIdsSamePhone : [id];

    const orderCountQb = this.customerRepository
      .createQueryBuilder('customer')
      .select('COUNT(order.id)', 'orderCount')
      .where('customer.id IN (:...idsForCount)', { idsForCount });

    if (isStoreScoped && storeIds.length > 0) {
      orderCountQb
        .leftJoin(
          'customer.orders',
          'order',
          'order.storeId IN (:...storeIds)',
          { storeIds },
        );
    } else {
      orderCountQb.leftJoin('customer.orders', 'order');
    }

    const orderCountRow = await orderCountQb.getRawOne<{
      orderCount: string | number;
    }>();

    const order_count =
      orderCountRow?.orderCount != null
        ? typeof orderCountRow.orderCount === 'string'
          ? parseInt(orderCountRow.orderCount, 10)
          : Number(orderCountRow.orderCount)
        : 0;

    const billing = (customer.billing_address ?? []).map((a) =>
      this.toBillingAddressDto(a),
    );
    const shipping = (customer.shipping_address ?? []).map((a) =>
      this.toShippingAddressDto(a),
    );

    const result = {
      id: customer.id,
      name: customer.name,
      email: customer.email ?? null,
      phone: customer.phone,
      order_count,
      billing_address: billing,
      shipping_address: shipping,
    };

    return new ResponseDto(
      true,
      'Customer retrieved successfully',
      200,
      result,
    );
  }

  update(id: number, updateCustomerDto: UpdateCustomerDto) {
    return `This action updates a #${id} customer`;
  }

  remove(id: number) {
    return `This action removes a #${id} customer`;
  }
}
