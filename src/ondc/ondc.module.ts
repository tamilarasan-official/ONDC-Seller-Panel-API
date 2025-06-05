import { Module } from '@nestjs/common';
import { OndcController } from './ondc.controller';
import { OndcService } from './ondc.service';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Store } from 'src/stores/entities/store.entity';
import { Product } from 'src/products/entities/product.entity';

@Module({
  imports: [TypeOrmModule.forFeature([Store, Product])],
  controllers: [OndcController],
  providers: [OndcService],
  exports: [OndcService],
})
export class OndcModule {} 