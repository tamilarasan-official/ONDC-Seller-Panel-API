import { Module } from '@nestjs/common';
import { ProductCategoriesService } from './product-categories.service';
import { ProductCategoriesController } from './product-categories.controller';
import { ProductCategory } from './entities/product-category.entity';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Category } from 'src/category/entities/category.entity';
import { UploadService } from 'src/shared/upload.service';
import { Attribute } from 'src/attributes/entities/attribute.entity';
import { ProductCategoryAttribute } from './entities/product-category-attribute.entity';
import { Store } from 'src/stores/entities/store.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ProductCategory,
      Category,
      Attribute,
      ProductCategoryAttribute,
      Store,
    ]),
  ],
  controllers: [ProductCategoriesController],
  providers: [ProductCategoriesService, UploadService],
  exports: [ProductCategoriesService],
})
export class ProductCategoriesModule {}
