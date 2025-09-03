import { Module } from '@nestjs/common';
import { CustomizationCategoriesService } from './customization-categories.service';
import { CustomizationCategoriesController } from './customization-categories.controller';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CustomizationCategory } from './entities/customization-category.entity';
import { CustomizationCategoryConfig } from './entities/customization-category-config.entity';
import { Product } from 'src/products/entities/product.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      CustomizationCategory,
      CustomizationCategoryConfig,
      Product,
    ]),
  ],
  controllers: [CustomizationCategoriesController],
  providers: [CustomizationCategoriesService],
  exports: [CustomizationCategoriesService],
})
export class CustomizationCategoriesModule {}
