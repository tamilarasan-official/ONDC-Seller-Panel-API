import { Inject, Injectable } from '@nestjs/common';
import { CreateOrderDto } from './dto/create-order.dto';
import { UpdateOrderDto } from './dto/update-order.dto';
import { CartDto } from './dto/cart.dto';
import { InjectRepository } from '@nestjs/typeorm';
import { Product } from 'src/products/entities/product.entity';
import { Repository } from 'typeorm';
import { Store } from 'src/stores/entities/store.entity';
import { ResponseDto } from 'src/shared/response.dto';
import { Order } from './entities/order.entity';
import { Customer } from 'src/customers/entities/customer.entity';
import { CustomerBillingAddress } from 'src/customers/entities/customer-billing-address.entity';
import { CustomerShippingAddress } from 'src/customers/entities/customer-shipping-address.entity';
import { OrderDetail } from './entities/order-detail.entity';

@Injectable()
export class OrdersService {
  constructor(
    @InjectRepository(Product)
    private readonly productRepository: Repository<Product>,

    @InjectRepository(Store)
    private readonly storeRepository: Repository<Store>,

    @InjectRepository(Order)
    private readonly orderRepository: Repository<Order>,

    @InjectRepository(Customer)
    private readonly customerRepository: Repository<Customer>,

    @InjectRepository(CustomerBillingAddress)
    private readonly customerBillingAddressRepository: Repository<CustomerBillingAddress>,

    @InjectRepository(CustomerShippingAddress)
    private readonly customerShippingAddressRepository: Repository<CustomerShippingAddress>,

    @InjectRepository(OrderDetail)
    private readonly orderDetailRepository: Repository<OrderDetail>,
  ) {}

  async create(createOrderDto: CreateOrderDto) {
    const order = this.orderRepository.create(createOrderDto);

    const store = await this.storeRepository.findOneBy({
      id: createOrderDto.store_id,
    });

    if (!store) {
      throw new ResponseDto(
        false,
        `Store with id ${createOrderDto.store_id} not found`,
        404,
      );
    }
    order.store = store;

    order.store_data = {
      name: store.name,
      logo: store.logo,
      gst_no: store.gst_no,
      fssai_no: store.fssai_no,
      address: store.address,
      gst_inclusive: store.config.is_gst_inclusive,
    };

    const customer = await this.customerRepository.findOneBy({
      phone: createOrderDto.contact_number,
    });

    if (!customer) {
      const customer = this.customerRepository.create({
        name: createOrderDto.contact_number,
        phone: createOrderDto.billing.phone,
        email: createOrderDto.billing.email,
      });
      await this.customerRepository.save(customer);
      order.customer = customer;
    }

    if (customer) {
      order.customer = customer;
    }

    const billingAddress = this.customerBillingAddressRepository.create({
      address1: createOrderDto.billing.address.address1,
      address2: createOrderDto.billing.address.address2,
      address3: createOrderDto.billing.address.address3,
      city: createOrderDto.billing.address.city,
      state: createOrderDto.billing.address.state,
      pincode: createOrderDto.billing.address.pincode,
      customer: order.customer,
    });

    await this.customerBillingAddressRepository.save(billingAddress);

    const shippingAddress = this.customerShippingAddressRepository.create({
      address1: createOrderDto.shipping.address.address1,
      address2: createOrderDto.shipping.address.address2,
      address3: createOrderDto.shipping.address.address3,
      city: createOrderDto.shipping.address.city,
      state: createOrderDto.shipping.address.state,
      pincode: createOrderDto.shipping.address.pincode,
      customer: order.customer,
      order: order,
    });

    await this.customerShippingAddressRepository.save(shippingAddress);
    order.shipping_address = shippingAddress;

    order.order_through = createOrderDto.order_through;
    order.delivery_type = createOrderDto.delivery_type;
    order.payment_method = createOrderDto.payment_method;
    order.payment_status = createOrderDto.payment_status;
    order.status = 'pending';
    order.external_order_id = createOrderDto.external_order_no;

    order.tax_amount = 0;
    order.discount_amount = 0;
    order.sub_total = 0;
    order.shipping_charge = createOrderDto.delivery_charge || 0;
    order.cgst = 0;
    order.sgst = 0;
    order.igst = 0;
    order.total_amount = 0;

    await this.orderRepository.save(order);

    const orderItems = await Promise.all(
      createOrderDto.items.map(async (item) => {
        const product = await this.productRepository.findOneBy({
          id: item.product_id,
          store: {
            id: store.id,
          },
        });

        if (!product) {
          throw new ResponseDto(
            false,
            `Product with id ${item.product_id} not found`,
            404,
          );
        }

        if (product.stock_quantity < item.quantity) {
          throw new ResponseDto(
            false,
            `Product with id ${item.product_id} has insufficient stock`,
            400,
          );
        }

        const orderDetail = this.orderDetailRepository.create({
          product: product,
          order: order,
          product_name: product.name,
          quantity: item.quantity,
          original_price: product.original_price,
          price: product.price,
          discount: product.discount,
          gst_price: product.gst_price,
          gst_percentage: product.gst_percentage,
          is_gst_inclusive: product.is_gst_inclusive,
        });

        return this.orderDetailRepository.save(orderDetail);
      }),
    );

    order.tax_amount = orderItems.reduce(
      (total, item) => total + item.gst_price * item.quantity,
      0,
    );
    order.discount_amount = orderItems.reduce(
      (total, item) =>
        total + (item.discount / 100) * item.price * item.quantity,
      0,
    );
    order.sub_total = orderItems.reduce(
      (total, item) => total + item.price * item.quantity,
      0,
    );
    order.shipping_charge = createOrderDto.delivery_charge;
    order.cgst = orderItems.reduce(
      (total, item) =>
        total +
        (item.gst_percentage / 2 / 100) *
          (item.price - (item.discount / 100) * item.price) *
          item.quantity,
      0,
    );

    order.sgst = order.cgst;

    order.total_amount = orderItems.reduce(
      (total, item) =>
        total +
        (item.price - (item.discount / 100) * item.price) * item.quantity +
        (item.gst_percentage / 100) *
          (item.price - (item.discount / 100) * item.price) *
          item.quantity,
      order.shipping_charge || 0,
    );

    await this.orderRepository.save(order);

    return new ResponseDto(true, `Order created successfully`, 201, order);
  }

  async findAll(page: number = 1, limit: number = 10, storeId?: number) {
    const [orders, total] = await this.orderRepository.findAndCount({
      where: storeId ? { store: { id: storeId } } : {},
      relations: {
        store: {
          category: true,
        },
        order_details: {
          product: true,
        },
        customer: true,
        shipping_address: true,
      },
      loadRelationIds: {
        relations: ['store'],
      },
      skip: (page - 1) * limit,
      take: limit,
      order: { id: 'DESC' },
    });

    if (!orders) {
      throw new ResponseDto(false, `No orders found`, 404);
    }

    const formattedOrders = await Promise.all(
      orders.map(async (order) => {
        const {
          orders: _,
          billing_address: __,
          shipping_address: ___,
          ...cleanedCustomer
        } = order.customer;

        const formattedDetails = await Promise.all(
          order.order_details.map(async (detail) => {
            return {
              product_id: detail.product.id,
              name: detail.product_name,
              quantity: detail.quantity,
              prices: {
                original_price: detail.original_price,
                price: detail.price,
                discount: detail.discount,
                gst_percentage: detail.gst_percentage,
                gst_price: detail.gst_price,
                is_gst_inclusive: detail.is_gst_inclusive,
              },
              rate_with_gst: detail.is_gst_inclusive
                ? (detail.price - (detail.discount / 100) * detail.price) *
                  detail.quantity
                : (detail.price -
                    (detail.discount / 100) *
                      (detail.price + detail.gst_price) +
                    detail.gst_price) *
                  detail.quantity,
              rate_without_gst: detail.is_gst_inclusive
                ? (detail.price - (detail.discount / 100) * detail.price) *
                  detail.quantity
                : (detail.price -
                    (detail.discount / 100) *
                      (detail.price + detail.gst_price) +
                    detail.gst_price) *
                  detail.quantity,
              gst_amount: detail.is_gst_inclusive
                ? 0
                : detail.gst_price * detail.quantity,
              discount_amount: detail.is_gst_inclusive
                ? (detail.discount / 100) * detail.price * detail.quantity
                : (detail.discount / 100) *
                  (detail.price + detail.gst_price) *
                  detail.quantity,
              total_amount: detail.is_gst_inclusive
                ? (detail.price - (detail.discount / 100) * detail.price) *
                  detail.quantity
                : (detail.price -
                    (detail.discount / 100) *
                      (detail.price + detail.gst_price) +
                    detail.gst_price) *
                  detail.quantity,
            };
          }),
        );

        return {
          ...order,
          customer: cleanedCustomer,
          order_details: formattedDetails,
        };
      }),
    );

    return new ResponseDto(true, `Orders retrieved successfully`, 200, {
      orders: formattedOrders,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    });
  }

  async findOne(id: number) {
    const order = await this.orderRepository.findOne({
      where: { id },
      relations: {
        store: {
          category: true,
        },
        order_details: {
          product: true,
        },
        customer: true,
        shipping_address: true,
      },
      loadRelationIds: {
        relations: ['store'],
      },
    });

    if (!order) {
      throw new ResponseDto(false, `Order with id ${id} not found`, 404);
    }

    const orderItems = order.order_details.map((detail) => {
      const quantity = detail.quantity;
      const discountRate = detail.discount / 100;
      const basePrice = detail.price;
      const gstPrice = detail.gst_price;

      const isGstInclusive = detail.is_gst_inclusive;

      const discountedPrice = basePrice - discountRate * basePrice;
      const discountedWithGst = isGstInclusive
        ? discountedPrice
        : discountedPrice + gstPrice;

      const totalAmount = discountedWithGst * quantity;

      const discountAmount = isGstInclusive
        ? discountRate * basePrice * quantity
        : discountRate * (basePrice + gstPrice) * quantity;

      const gstAmount = isGstInclusive ? 0 : gstPrice * quantity;

      return {
        product_id: detail.product.id,
        name: detail.product_name,
        quantity,
        prices: {
          original_price: detail.original_price,
          price: detail.price,
          discount: detail.discount,
          gst_percentage: detail.gst_percentage,
          gst_price: detail.gst_price,
          is_gst_inclusive: detail.is_gst_inclusive,
        },
        rate_with_gst: discountedWithGst * quantity,
        rate_without_gst: discountedPrice * quantity,
        gst_amount: gstAmount,
        discount_amount: discountAmount,
        total_amount: totalAmount,
      };
    });

    const { order_details, customer, ...restOrder } = order;

    const {
      orders: _,
      billing_address: __,
      shipping_address: ___,
      ...cleanedCustomer
    } = customer;

    const orderResponse = {
      ...restOrder,
      customer: cleanedCustomer,
      order_details: orderItems,
    };

    return new ResponseDto(
      true,
      `Order retrieved successfully`,
      200,
      orderResponse,
    );
  }

  update(id: number, updateOrderDto: UpdateOrderDto) {
    return `This action updates a #${id} order`;
  }

  remove(id: number) {
    return `This action removes a #${id} order`;
  }

  async cartSummary(cartDto: CartDto) {
    const { items, store_id, user, apply } = cartDto;

    const store = await this.storeRepository.findOneBy({ id: store_id });
    if (!store) {
      throw new ResponseDto(false, `Store with id ${store_id} not found`, 404);
    }

    const cartItems = await Promise.all(
      items.map(async (item) => {
        const product = await this.productRepository.findOneBy({
          id: item.product_id,
          store: {
            id: store.id,
          },
        });

        if (!product) {
          throw new ResponseDto(
            false,
            `Product with id ${item.product_id} not found`,
            404,
          );
        }

        if (product.stock_quantity < item.quantity) {
          throw new ResponseDto(
            false,
            `Product with id ${item.product_id} has insufficient stock`,
            400,
          );
        }

        const originalPrice = Number(product.original_price);
        const basePrice = Number(product.price);
        const discount = Number(product.discount);
        const gstPercentage = Number(product.gst_percentage);
        const isGstInclusive = product.is_gst_inclusive;

        const discountAmountPerUnit = (discount / 100) * basePrice;
        const discountedPrice = basePrice - discountAmountPerUnit;

        let rateWithGst: number, rateWithoutGst: number, gstAmount: number;

        if (isGstInclusive) {
          const priceExcludingGst = discountedPrice / (1 + gstPercentage / 100);
          gstAmount = discountedPrice - priceExcludingGst;
          rateWithoutGst = priceExcludingGst * item.quantity;
          rateWithGst = discountedPrice * item.quantity;
        } else {
          gstAmount = (gstPercentage / 100) * discountedPrice;
          rateWithoutGst = discountedPrice * item.quantity;
          rateWithGst = (discountedPrice + gstAmount) * item.quantity;
        }

        const totalDiscount = discountAmountPerUnit * item.quantity;

        return {
          product_id: product.id,
          name: product.name,
          quantity: item.quantity,
          prices: {
            original_price: originalPrice,
            price: basePrice,
            discount,
            gst_percentage: gstPercentage,
            is_gst_inclusive: isGstInclusive,
          },
          rate_with_gst: rateWithGst,
          rate_without_gst: rateWithoutGst,
          gst_amount: gstAmount * item.quantity,
          discount_amount: totalDiscount,
          total_amount: rateWithGst,
        };
      }),
    );

    const summary = cartItems.reduce(
      (products, item) => {
        products.sub_total += item.rate_without_gst;
        products.total_tax += item.gst_amount;
        products.discount_total += item.discount_amount;
        products.total += item.total_amount;
        return products;
      },
      {
        sub_total: 0,
        total_tax: 0,
        discount_total: 0,
        shipping_cost: 0,
        total: 0,
      },
    );

    return new ResponseDto(true, `Cart summary retrieved successfully`, 200, {
      store_id: store.id,
      items: cartItems,
      summary,
    });
  }
}
