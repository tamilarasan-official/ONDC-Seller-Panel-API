import { Inject, Injectable } from '@nestjs/common';
import { CreateOrderDto } from './dto/create-order.dto';
import { UpdateOrderDto } from './dto/update-order.dto';
import { CartDto } from './dto/cart.dto';
import { InjectRepository } from '@nestjs/typeorm';
import { Product } from 'src/products/entities/product.entity';
import { Repository } from 'typeorm';
import { Store } from 'src/stores/entities/store.entity';
import { ResponseDto } from 'src/shared/response.dto';

@Injectable()
export class OrdersService {
  constructor(
    @InjectRepository(Product)
    private readonly productRepository: Repository<Product>,

    @InjectRepository(Store)
    private readonly storeRepository: Repository<Store>,
  ) {}

  create(createOrderDto: CreateOrderDto) {
    return 'This action adds a new order';
  }

  findAll() {
    return `This action returns all orders`;
  }

  findOne(id: number) {
    return `This action returns a #${id} order`;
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
          store: store,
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

        return {
          product_id: product.id,
          name: product.name,
          quantity: item.quantity,
          prices: {
            original_price: product.original_price,
            price: product.price,
            discount: product.discount,
            gst_percentage: product.gst_percentage,
            gst_price: product.gst_price,
            is_gst_inclusive: product.is_gst_inclusive,
          },
          rate_with_gst: product.is_gst_inclusive
            ? (product.price - (product.discount / 100) * product.price) *
              item.quantity
            : (product.price -
                (product.discount / 100) * (product.price + product.gst_price) +
                product.gst_price) *
              item.quantity,
          rate_without_gst: product.is_gst_inclusive
            ? (product.price - (product.discount / 100) * product.price) *
              item.quantity
            : (product.price -
                (product.discount / 100) * (product.price + product.gst_price) +
                product.gst_price) *
              item.quantity,
          gst_amount: product.is_gst_inclusive
            ? 0
            : product.gst_price * item.quantity,
          discount_amount: product.is_gst_inclusive
            ? (product.discount / 100) * product.price * item.quantity
            : (product.discount / 100) *
              (product.price + product.gst_price) *
              item.quantity,
          total_amount: product.is_gst_inclusive
            ? (product.price - (product.discount / 100) * product.price) *
              item.quantity
            : (product.price -
                (product.discount / 100) * (product.price + product.gst_price) +
                product.gst_price) *
              item.quantity,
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
      summary: summary,
    });
  }
}
