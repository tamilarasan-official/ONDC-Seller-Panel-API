import { Injectable } from '@nestjs/common';
import { StoresService } from 'src/stores/stores.service';
import { ProductsService } from 'src/products/products.service';
import { OrdersService } from 'src/orders/orders.service';
import { ResponseDto } from 'src/shared/response.dto';
import { InvoicesService } from 'src/invoices/invoices.service';
import {
  INVOICE_STATUS,
  ORDER_STATUS,
  STORE_STATUS,
} from 'src/config/constants';
import { FilterDto } from './dto/create-filter.dto';
import { ProductCategory } from 'src/product-categories/entities/product-category.entity';
import { Repository } from 'typeorm';
import { InjectRepository } from '@nestjs/typeorm';
import { Store } from 'src/stores/entities/store.entity';
import { Category } from 'src/category/entities/category.entity';

@Injectable()
export class FiltersService {
  constructor(
    @InjectRepository(Category)
    private readonly categoryRepository: Repository<Category>,
    private readonly storeService: StoresService,
    private readonly productService: ProductsService,
    private readonly orderService: OrdersService,
    private readonly invoiceService: InvoicesService,

    @InjectRepository(ProductCategory)
    private readonly productCategoryRepository: Repository<ProductCategory>,

    @InjectRepository(Store)
    private readonly storeRepository: Repository<Store>,
  ) {}

  async applyFilters(filter: FilterDto, req?: any): Promise<ResponseDto<any>> {

    switch (filter.entity) {
      case 'store': {
        const response = await fetch(`${process.env.BACKEND_BASE_URL}/stores/list` , {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: req?.headers?.authorization ?? '',
          },
          body: JSON.stringify(filter),
        });
        const storeData = await response.json();
        return new ResponseDto(true, 'Fetched successfully', 200, {
          data: storeData.data.stores,
        });
      }

      case 'product': {
        const response = await fetch(`${process.env.BACKEND_BASE_URL}/products/list` , {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: req?.headers?.authorization ?? '',
          },
          body: JSON.stringify(filter),
        });
        const productData = await response.json();
        return new ResponseDto(true, 'Fetched successfully', 200, {
          data: productData.data.products,
        });
      }

      case 'order': {
        const response = await fetch(`${process.env.BACKEND_BASE_URL}/orders/list` , {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: req?.headers?.authorization ?? '',
          },
          body: JSON.stringify(filter),
        });
        const orderData = await response.json();
        return new ResponseDto(true, 'Fetched successfully', 200, {
          data: orderData.data.orders,
        });
      }

      case 'invoice': {
        const response = await fetch(`${process.env.BACKEND_BASE_URL}/invoices/list` , {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: req?.headers?.authorization ?? '',
          },
          body: JSON.stringify(filter),
        });
        const invoiceData = await response.json();
        return new ResponseDto(true, 'Fetched successfully', 200, {
          data: invoiceData.data.invoice,
        });
      }

      default:
        return new ResponseDto(false, 'Invalid entity type', 400);
    }
  }

  async getFilters(entity: string, user?: any): Promise<ResponseDto<any>> {
    console.log('user: ', user);
    const roles = user?.roles || [];
    const isSuperAdmin = roles.includes(1) || roles.includes(2);
    const isStoreAdmin = roles.includes(3) || roles.includes(4);

    const categoryOptions = await this.categoryRepository
      .createQueryBuilder('category')
      .select(['category.id AS id', 'category.name AS name'])
      .where('category.id IS NOT NULL')
      .andWhere('category.name IS NOT NULL')
      .getRawMany();

    let productCategoryOptions: any[] = [];

    const qb = this.productCategoryRepository
      .createQueryBuilder('productCategory')
      .leftJoin('productCategory.category', 'category')
      .select(['productCategory.id AS id', 'productCategory.name AS name']);

    if (isStoreAdmin) {
      console.log('isStoreAdmin: ', isStoreAdmin);
      const storeIds = user?.stores || [];

      const categoryIds = await this.storeRepository
        .createQueryBuilder('store')
        .leftJoin('store.category', 'category')
        .select('DISTINCT category.id', 'id')
        .where('store.id IN (:...ids)', { ids: storeIds })
        .getRawMany();

      const categoryIdList = categoryIds.map((c) => c.id);

      qb.where('category.id IN (:...categoryIds)', {
        categoryIds: categoryIdList,
      });
    }

    productCategoryOptions = await qb.getRawMany();

    let filters: { key: string; name: string; options: any[] }[] = [];

    switch (entity) {
      case 'store':
        filters = [
          {
            name: 'Store Status',
            key: 'status',
            options: STORE_STATUS,
          },
          {
            name: 'Category',
            key: 'category_id',
            options: categoryOptions,
          },
        ];
        break;

      case 'product':
        filters = [
          {
            name: 'Product Category',
            key: 'category_id',
            options: productCategoryOptions,
          },
        ];
        break;

      case 'order':
        filters = [
          {
            name: 'Order Status',
            key: 'status',
            options: ORDER_STATUS,
          },
        ];
        break;

      case 'invoice':
        filters = [
          {
            name: 'Invoice Status',
            key: 'status',
            options: INVOICE_STATUS,
          },
        ];
        break;

      default:
        return new ResponseDto(false, 'Invalid entity for filters', 400);
    }

    return new ResponseDto(true, 'Static filters fetched', 200, { filters });
  }
}
