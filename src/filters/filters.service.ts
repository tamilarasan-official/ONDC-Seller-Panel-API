import { Injectable } from '@nestjs/common';
import { StoresService } from 'src/stores/stores.service';
import { ProductsService } from 'src/products/products.service';
import { OrdersService } from 'src/orders/orders.service';
import { ResponseDto } from 'src/shared/response.dto';
import { InvoicesService } from 'src/invoices/invoices.service';
import { INVOICE_STATUS, ORDER_STATUS, STORE_STATUS } from 'src/config/constants';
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

  // async getFilters(entity: string, user?: any): Promise<ResponseDto<any>> {
  //   const roles = user?.roles || [];
  //   const isSuperAdmin = roles.includes(1) || roles.includes(2);
  //   const isStoreAdmin = roles.includes(3) || roles.includes(4);

  //   const storeCategoryData = await this.categoryRepository
  //     .createQueryBuilder('category')
  //     .where('category.id IS NOT NULL')
  //     .andWhere('category.name IS NOT NULL')
  //     .getMany();


  //   let allProductCategories: any
  //   if (isSuperAdmin) {
  //     allProductCategories = storeCategoryData
  //   }

  //   if (isStoreAdmin) {
  //     const stores = await this.storeRepository
  //       .createQueryBuilder('store')
  //       .leftJoinAndSelect('store.category', 'category')
  //       .leftJoinAndSelect('store.address', 'address')
  //       .where('store.id IN (:...ids)', { ids: user?.stores || [] })
  //       .getMany();

  //     const categoryIds = stores
  //       .map((store: any) => store?.category?.id)
  //       .filter((id: any) => !!id);

  //     const productCategories = await this.productCategoryRepository
  //       .createQueryBuilder('productCategory')
  //       .leftJoinAndSelect('productCategory.category', 'category')
  //       .where('category.id IN (:...categoryIds)', { categoryIds })
  //       .getMany();

  //     allProductCategories = productCategories.filter(
  //       (cat: any) => cat?.id && cat?.name
  //     );
  //   }

  //   const categoryOptions = storeCategoryData?.map((cat: any) => ({
  //     id: cat.id,
  //     name: cat.name,
  //   })) || [];

  //   const productCategoryOptions = allProductCategories.map((cat: any) => ({
  //     id: cat.id,
  //     name: cat.name,
  //   }));

  //   let filters: { key: string; name: string; options: any[] }[] = [];

  //   switch (entity) {
  //     case 'store':
  //       filters = [
  //         {
  //           name: 'Store Status',
  //           key: 'status',
  //           options: STORE_STATUS.map(s => ({ id: s.id, name: s.name })),
  //         },
  //         {
  //           name: 'Category',
  //           key: 'category_id',
  //           options: categoryOptions,
  //         },
  //       ];
  //       break;

  //     case 'product':
  //       filters = [
  //         {
  //           name: 'Product Category',
  //           key: 'category_id',
  //           options: productCategoryOptions,
  //         },
  //       ];
  //       break;

  //     case 'order':
  //       filters = [
  //         {
  //           name: 'Order Status',
  //           key: 'status',
  //           options: ORDER_STATUS.map(s => ({ id: s.id, name: s.name })),
  //         },
  //       ];
  //       break;

  //     case 'invoice':
  //       filters = [
  //         {
  //           name: 'Invoice Status',
  //           key: 'status',
  //           options: INVOICE_STATUS.map(s => ({ id: s.id, name: s.name })),
  //         },
  //       ];
  //       break;

  //     default:
  //       return new ResponseDto(false, 'Invalid entity for filters', 400);
  //   }

  //   return new ResponseDto(true, 'Static filters fetched', 200, {
  //     filters,
  //   });
  // }

  async getFilters(entity: string, user?: any): Promise<ResponseDto<any>> {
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

    if (isSuperAdmin) {
      productCategoryOptions = await this.productCategoryRepository
        .createQueryBuilder('productCategory')
        .select(['productCategory.id AS id', 'productCategory.name AS name'])
        .where('productCategory.id IS NOT NULL')
        .andWhere('productCategory.name IS NOT NULL')
        .getRawMany();

    } else if (isStoreAdmin) {
      const storeIds = user?.stores || [];

      if (storeIds.length > 0) {
        const categoryIds = await this.storeRepository
          .createQueryBuilder('store')
          .leftJoin('store.category', 'category')
          .select('DISTINCT category.id', 'id')
          .where('store.id IN (:...ids)', { ids: storeIds })
          .andWhere('category.id IS NOT NULL')
          .getRawMany();

        const categoryIdList = categoryIds.map(c => c.id);

        if (categoryIdList.length > 0) {
          productCategoryOptions = await this.productCategoryRepository
            .createQueryBuilder('productCategory')
            .leftJoin('productCategory.category', 'category')
            .select(['productCategory.id AS id', 'productCategory.name AS name'])
            .where('category.id IN (:...categoryIds)', { categoryIds: categoryIdList })
            .andWhere('productCategory.id IS NOT NULL')
            .andWhere('productCategory.name IS NOT NULL')
            .getRawMany();
        }
      }
    }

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
