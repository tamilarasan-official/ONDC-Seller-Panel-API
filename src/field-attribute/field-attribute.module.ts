import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { FieldAttribute } from './entities/field-attribute.entity';
import { FieldAttributeService } from './field-attribute.service';
import { FieldAttributeController } from './field-attribute.controller';
import { Category } from '../category/entities/category.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([FieldAttribute, Category]) 
  ],
  controllers: [FieldAttributeController], 
  providers: [FieldAttributeService],
  exports: [FieldAttributeService],
})
export class FieldAttributeModule {}
