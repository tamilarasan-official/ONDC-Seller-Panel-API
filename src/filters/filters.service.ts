import { Injectable } from '@nestjs/common';
import { StoresService } from 'src/stores/stores.service';
import { ProductsService } from 'src/products/products.service';
import { OrdersService } from 'src/orders/orders.service';
import { ResponseDto } from 'src/shared/response.dto';
import { InvoicesService } from 'src/invoices/invoices.service';
import { CategoryService } from 'src/category/category.service';
import { invoiceStatus, orderStatus, productStatus, storeStatus } from 'src/config/constants';
import { FilterDto } from './dto/create-filter.dto';
import { ProductCategory } from 'src/product-categories/entities/product-category.entity';
import { In, QueryBuilder, Repository } from 'typeorm';
import { InjectRepository } from '@nestjs/typeorm';
import { Store } from 'src/stores/entities/store.entity';

@Injectable()
export class FiltersService {

  constructor(
    private readonly categoryService: CategoryService,
    private readonly storeService: StoresService,
    private readonly productService: ProductsService,
    private readonly orderService: OrdersService,
    private readonly invoiceService: InvoicesService,

    @InjectRepository(ProductCategory)
    private readonly productCategoryRepository: Repository<ProductCategory>,

    @InjectRepository(Store)
    private readonly storeRepository: Repository<Store>

  ) { }

  async applyFilters(filter: FilterDto): Promise<ResponseDto<any>> {

    const page = filter.page ?? 1;
    const limit = filter.limit ?? 10;

    switch (filter.entity) {
      case 'store': {
        const storeData: any = await this.storeService.findAll(
          page,
          limit,
          filter
        );

        return new ResponseDto(true, 'Fetched successfully', 200, {
          data: storeData.data.stores,
        });
      }

      case 'product': {
        const productData: any = await this.productService.findAll(
          page,
          limit,
          filter
        );

        return new ResponseDto(true, 'Fetched successfully', 200, {
          data: productData.data.products,
        });
      }

      case 'order': {
        const orderData: any = await this.orderService.findAll(
          page,
          limit,
          filter
        );

        return new ResponseDto(true, 'Fetched successfully', 200, {
          data: orderData.data.orders,
        });
      }

      case 'invoice': {
        const invoiceData: any = await this.invoiceService.findAll(
          page,
          limit,
          filter
        );

        return new ResponseDto(true, 'Fetched successfully', 200, {
          data: invoiceData.data.invoice,
        });
      }

      default:
        return new ResponseDto(false, 'Invalid entity type', 400);
    }
  }

  async getFilters(entity: string, user?: any): Promise<ResponseDto<any>> {
    const roles = user?.roles || [];
    const isSuperAdmin = roles.includes(1) || roles.includes(2);
    const isStoreAdmin = roles.includes(3) || roles.includes(4);

    const storeCategoryData = await this.categoryService.findAll();

    let allProductCategories: any
    if (isSuperAdmin) {
      allProductCategories = storeCategoryData?.data
        ?.flatMap((category: any) => category.categories || [])
        .filter((cat: any) => cat?.id && cat?.name) || [];
    }

    if (isStoreAdmin) {
      const stores = await this.storeRepository
        .createQueryBuilder('store')
        .leftJoinAndSelect('store.category', 'category')
        .leftJoinAndSelect('store.address', 'address')
        .where('store.id IN (:...ids)', { ids: user?.stores || [] })
        .getMany();

      const categoryIds = stores
        .map((store: any) => store?.category?.id)
        .filter((id: any) => !!id);

      const productCategories = await this.productCategoryRepository
        .createQueryBuilder('productCategory')
        .leftJoinAndSelect('productCategory.category', 'category')
        .where('category.id IN (:...categoryIds)', { categoryIds })
        .getMany();

      allProductCategories = productCategories.filter(
        (cat: any) => cat?.id && cat?.name
      );
    }

    const categoryOptions = storeCategoryData?.data?.map((cat: any) => ({
      id: cat.id,
      name: cat.name,
    })) || [];

    const productCategoryOptions = allProductCategories.map((cat: any) => ({
      id: cat.id,
      name: cat.name,
    }));

    let filters: { key: string; name: string; options: any[] }[] = [];

    switch (entity) {
      case 'store':
        filters = [
          {
            name: 'Store Status',
            key: 'status',
            options: storeStatus.map(s => ({ id: s.id, name: s.name })),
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
            options: orderStatus.map(s => ({ id: s.id, name: s.name })),
          },
        ];
        break;

      case 'invoice':
        filters = [
          {
            name: 'Invoice Status',
            key: 'status',
            options: invoiceStatus.map(s => ({ id: s.id, name: s.name })),
          },
        ];
        break;

      default:
        return new ResponseDto(false, 'Invalid entity for filters', 400);
    }

    return new ResponseDto(true, 'Static filters fetched', 200, {
      filters,
    });
  }
}
