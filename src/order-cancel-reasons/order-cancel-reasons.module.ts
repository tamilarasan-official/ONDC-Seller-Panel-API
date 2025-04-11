import { Module } from '@nestjs/common';
import { OrderCancelReasonsService } from './order-cancel-reasons.service';
import { OrderCancelReasonsController } from './order-cancel-reasons.controller';

@Module({
  controllers: [OrderCancelReasonsController],
  providers: [OrderCancelReasonsService],
})
export class OrderCancelReasonsModule {}
