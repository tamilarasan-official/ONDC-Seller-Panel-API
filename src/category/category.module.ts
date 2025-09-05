import { Module } from '@nestjs/common';
import { CategoryService } from './category.service';
import { CategoryController } from './category.controller';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Category } from './entities/category.entity';
import { ProductCategory } from 'src/product-categories/entities/product-category.entity';
import { CategoryAttribute } from './entities/category-attribute.entity';
import { Attribute } from 'src/attributes/entities/attribute.entity';
import { UploadService } from 'src/shared/upload.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Category,
      ProductCategory,
      CategoryAttribute,
      Attribute,
    ]),
  ],
  controllers: [CategoryController],
  providers: [CategoryService, UploadService],
  exports: [CategoryService],
})
export class CategoryModule {}
