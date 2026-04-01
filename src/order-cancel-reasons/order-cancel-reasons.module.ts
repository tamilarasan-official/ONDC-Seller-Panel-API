import { Module } from '@nestjs/common';
import { OrderCancelReasonsService } from './order-cancel-reasons.service';
import { OrderCancelReasonsController } from './order-cancel-reasons.controller';
import { TypeOrmModule } from '@nestjs/typeorm';
import { OrderCancelReason } from './entities/order-cancel-reason.entity';
import { HttpModule } from '@nestjs/axios';
import { ConfigModule } from '@nestjs/config';

@Module({
  imports: [
    TypeOrmModule.forFeature([OrderCancelReason]),
    HttpModule,
    ConfigModule,
  ],
  controllers: [OrderCancelReasonsController],
  providers: [OrderCancelReasonsService],
  exports: [OrderCancelReasonsService], // Export the service if needed in other modules
})
export class OrderCancelReasonsModule {}
