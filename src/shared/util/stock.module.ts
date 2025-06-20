// stock.module.ts
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ProductInventory } from '../../products/entities/product-inventory.entity';
import { StockService } from './stock.service';

@Module({
  imports: [TypeOrmModule.forFeature([ProductInventory])],
  providers: [StockService],
  exports: [StockService],
})
export class StockModule {}
