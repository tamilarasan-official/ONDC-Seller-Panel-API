import { Module } from '@nestjs/common';
import { AttributesService } from './attributes.service';
import { AttributesController } from './attributes.controller';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Variant } from './entities/variant.entity';
import { Attribute } from './entities/attribute.entity';
import { Store } from 'src/stores/entities/store.entity';
import { Category } from 'src/category/entities/category.entity';
import { CategoryAttribute } from 'src/category/entities/category-attribute.entity';

@Module({
  imports: [TypeOrmModule.forFeature([Variant, Attribute, Store, Category, CategoryAttribute])],
  controllers: [AttributesController],
  providers: [AttributesService],
  exports: [AttributesService],
})
export class AttributesModule {}
