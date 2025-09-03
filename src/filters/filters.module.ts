import { Module } from '@nestjs/common';
import { FiltersService } from './filters.service';
import { FiltersController } from './filters.controller';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Store } from 'src/stores/entities/store.entity';
import { StoresModule } from 'src/stores/stores.module';
import { Product } from 'src/products/entities/product.entity';
import { ProductsModule } from 'src/products/products.module';
import { Order } from 'src/orders/entities/order.entity';
import { OrdersModule } from 'src/orders/orders.module';
import { InvoicesModule } from 'src/invoices/invoices.module';
import { Invoice } from 'src/invoices/entities/invoice.entity';
import { CategoryModule } from 'src/category/category.module';
import { ProductCategoriesModule } from 'src/product-categories/product-categories.module';
import { ProductCategory } from 'src/product-categories/entities/product-category.entity';
import { Category } from 'src/category/entities/category.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Store,
      Product,
      Order,
      Invoice,
      Category,
      ProductCategory,
    ]),
    // CategoryModule,
    StoresModule,
    ProductsModule,
    OrdersModule,
    InvoicesModule,
  ],
  controllers: [FiltersController],
  providers: [FiltersService],
})
export class FiltersModule {}
