import { Injectable } from '@nestjs/common';
import { StoresService } from 'src/stores/stores.service';
import { ProductsService } from 'src/products/products.service';
import { OrdersService } from 'src/orders/orders.service';
import { ResponseDto } from 'src/shared/response.dto';
import { InvoicesService } from 'src/invoices/invoices.service';
import {
  INVOICE_STATUS,
  ORDER_STATUS,
  PRODUCT_STATUS,
  RETURN_STATUS,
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
  ) { }

  async applyFilters(filter: FilterDto, user?: any, orgCode?: string): Promise<ResponseDto<any>> {

    switch (filter.entity) {
      case 'store': {
        const storeData: any = await this.storeService.findAll(
          filter.page,
          filter.limit,
          filter,
          filter.group,
          user,
          orgCode
        );

        return new ResponseDto(true, 'Fetched successfully', 200, {
          data: storeData.data.stores,
        });
      }
      case 'product': {
        const productData: any = await this.productService.findAll(
          filter.page,
          filter.limit,
          filter,
          filter.group,
          filter.store_id,
          filter.type
        );
        return new ResponseDto(true, 'Fetched successfully', 200, {
          data: productData.data.products,
        });
      }
      case 'order': {
        const orderData: any = await this.orderService.findAll(
          filter.page,
          filter.limit,
          filter,
          filter.store_id,
          orgCode
        );

        return new ResponseDto(true, 'Fetched successfully', 200, {
          data: orderData.data.orders,
        });
      }
      case 'invoice': {
        const invoiceData: any = await this.invoiceService.findAll(
          filter.page,
          filter.limit,
          filter,
          filter.type,
          filter.store_id,
          filter.group,
          false,
          orgCode
        );

        return new ResponseDto(true, 'Fetched successfully', 200, {
          data: invoiceData.data.invoice,
        });
      }
      default:
        return new ResponseDto(false, 'Invalid entity type', 400);
    }
  }

  async getFilters(entity: string, storeId?: number, orgCode?: any): Promise<ResponseDto<any>> {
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

    const categoryIds = await this.storeRepository
      .createQueryBuilder('store')
      .leftJoin('store.category', 'category')
      .select('DISTINCT category.id', 'id')
      .where('store.id = :storeId', { storeId })
      .andWhere('store.organization_code = :orgCode', { orgCode })
      .getRawMany();

    const categoryIdList = categoryIds.map((c) => c.id);

    if (categoryIdList.length > 0) {
      qb.where('category.id IN (:...categoryIds)', {
        categoryIds: categoryIdList,
      });
    } else {
      qb.where('1 = 0');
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
            name: 'Product Status',
            key: 'status',
            options: PRODUCT_STATUS,
          },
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

      case 'return':
        filters = [
          {
            name: 'Return Status',
            key: 'status',
            options: RETURN_STATUS
          },
        ];
        break;

      default:
        return new ResponseDto(false, 'Invalid entity for filters', 400);
    }

    return new ResponseDto(true, 'Static filters fetched', 200, { filters });
  }
}
