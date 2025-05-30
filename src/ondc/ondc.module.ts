import { Module } from '@nestjs/common';
import { OndcController } from './ondc.controller';
import { OndcService } from './ondc.service';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Store } from 'src/stores/entities/store.entity';

@Module({
  imports: [TypeOrmModule.forFeature([Store])],
  controllers: [OndcController],
  providers: [OndcService],
  exports: [OndcService],
})
export class OndcModule {} 