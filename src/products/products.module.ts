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
import { Store } from '../stores/entities/store.entity';
import { ProductCategory } from '../product-categories/entities/product-category.entity';
import { FieldAttributeModule } from '../field-attribute/field-attribute.module';
import { Category } from '../category/entities/category.entity';
import { Variant } from 'src/attributes/entities/variant.entity';
import { CustomizationCategory } from 'src/customization-categories/entities/customization-category.entity';
import { CustomizationCategoriesModule } from 'src/customization-categories/customization-categories.module';
import { UploadModule } from 'src/shared/upload.module';
import { ProductAddon } from './entities/product-addon.entity';
import { Attribute } from 'src/attributes/entities/attribute.entity';
import { ProductAttribute } from './entities/product-attribute.entity';
import { CategoryAttribute } from 'src/category/entities/category-attribute.entity';
import { ProductCategoryAttribute } from 'src/product-categories/entities/product-category-attribute.entity';
import { ProductAdditionalInformation } from './entities/product-additional-information.entity';
import { StoreConfigProductTimings } from 'src/stores/entities/store-config-product-timing.entity';
import { Review } from 'src/reviews/entities/review.entity';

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
      Store,
      ProductCategory,
      Category,
      Variant,
      CustomizationCategory,
      ProductAddon,
      Attribute,
      ProductAttribute,
      CategoryAttribute,
      ProductCategoryAttribute,
      ProductAdditionalInformation,
      StoreConfigProductTimings,
      Review
    ]),
    FieldAttributeModule,
    CustomizationCategoriesModule,
    UploadModule,
  ],
  controllers: [ProductsController],
  providers: [ProductsService],
  exports: [ProductsService],
})
export class ProductsModule {}
