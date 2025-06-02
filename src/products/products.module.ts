import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ProductsService } from './products.service';
import { ProductsController } from './products.controller';
import { Product } from './entities/product.entity';
import { ProductImage } from './entities/product-image.entity';
import { ProductTag } from './entities/product-tag.entity';
import { ProductManufacturer } from './entities/product-manufacturer.entity';
import { ProductVariant } from './entities/product-variants.entity';
import { ProductVariantCombination } from './entities/product-variant-combination.entity';
import { ProductInventory } from './entities/product-inventory.entity';
import { ProductCustomization } from './entities/product-customization.entity';
import { Store } from '../stores/entities/store.entity';
import { ProductCategory } from '../product-categories/entities/product-category.entity';
import { FieldAttributeModule } from '../field-attribute/field-attribute.module';
import { Category } from '../category/entities/category.entity';
import { Variant } from 'src/attributes/entities/variant.entity';
import { ProductCustomizationAddon } from './entities/product-customization-addon.entity';
import { CustomizationCategory } from 'src/customization-categories/entities/customization-category.entity';
import { CustomizationCategoriesModule } from 'src/customization-categories/customization-categories.module';
import { UploadModule } from 'src/shared/upload.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Product,
      ProductImage,
      ProductTag,
      ProductManufacturer,
      ProductVariant,
      ProductVariantCombination,
      ProductInventory,
      ProductCustomization,
      ProductCustomizationAddon,
      Store,
      ProductCategory,
      Category,
      Variant,
      CustomizationCategory,
    ]),
    FieldAttributeModule,
    CustomizationCategoriesModule,
    UploadModule
  ],
  controllers: [ProductsController],
  providers: [ProductsService],
  exports: [ProductsService],
})
export class ProductsModule {}
