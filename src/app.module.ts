import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { TypeOrmModule } from '@nestjs/typeorm';
import { join } from 'path';
import { CategoryModule } from './category/category.module';
import { ProductCategoriesModule } from './product-categories/product-categories.module';
import { StoresModule } from './stores/stores.module';
import { AttributesModule } from './attributes/attributes.module';
import { ProductsModule } from './products/products.module';
import { CustomizationCategoriesModule } from './customization-categories/customization-categories.module';

@Module({
  imports: [
    TypeOrmModule.forRoot({
      type: 'postgres',
      host: 'localhost',
      port: 5432,
      username: 'postgres',
      password: 'Valar@12345',
      database: 'admin_api',
      entities: [join(__dirname, '**/*.entity{.ts,.js}')],
      synchronize: false
    }),
    CategoryModule,
    ProductCategoriesModule,
    StoresModule,
    AttributesModule,
    ProductsModule,
    CustomizationCategoriesModule
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
