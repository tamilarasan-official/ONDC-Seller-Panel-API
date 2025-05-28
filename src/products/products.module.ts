import { Module } from '@nestjs/common';
import { ProductsService } from './products.service';
import { ProductsController } from './products.controller';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Product } from './entities/product.entity';
import { ProductCategory } from 'src/product-categories/entities/product-category.entity';
import { Store } from 'src/stores/entities/store.entity';
import { Variant } from 'src/attributes/entities/variant.entity';
import { ProductImage } from './entities/product-image.entity';
import { ProductInventory } from './entities/product-inventory.entity';
import { ProductManufacturer } from './entities/product-manufacturer.entity';
import { ProductTag } from './entities/product-tag.entity';
import { ProductVariant } from './entities/product-variants.entity';
import { CustomizationCategory } from 'src/customization-categories/entities/customization-category.entity';
import { ProductCustomization } from './entities/product-customization.entity';
import { UploadService } from 'src/shared/upload.service';
import { ProductCustomizationAddon } from './entities/product-customization-addon.entity';
import { ProductVariantCombination } from './entities/product-variant-combination.entity';

@Module({
  imports: [TypeOrmModule.forFeature([
    Product,
    ProductCategory,
    Store,
    Variant,
    ProductImage,
    ProductInventory,
    ProductManufacturer,
    ProductTag,
    ProductVariant,
    ProductVariantCombination,
    CustomizationCategory,
    ProductCustomization,
    ProductCustomizationAddon
  ])],
  controllers: [ProductsController],
  providers: [ProductsService, UploadService],
  exports: [ProductsService]
})
export class ProductsModule {}
