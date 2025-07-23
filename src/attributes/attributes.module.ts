import { Module } from '@nestjs/common';
import { AttributesService } from './attributes.service';
import { AttributesController } from './attributes.controller';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Variant } from './entities/variant.entity';
import { Attribute } from './entities/attribute.entity';

@Module({
  imports: [TypeOrmModule.forFeature([
    Variant, Attribute
  ])],
  controllers: [AttributesController],
  providers: [AttributesService],
  exports: [AttributesService]
})
export class AttributesModule {}
