import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { TypeOrmModule } from '@nestjs/typeorm';
import { join } from 'path';
import { CategoryModule } from './category/category.module';
import { ProductCategoriesModule } from './product-categories/product-categories.module';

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
    ProductCategoriesModule
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
