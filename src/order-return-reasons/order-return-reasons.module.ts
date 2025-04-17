import { Module } from '@nestjs/common';
import { OrderReturnReasonsService } from './order-return-reasons.service';
import { OrderReturnReasonsController } from './order-return-reasons.controller';

@Module({
  controllers: [OrderReturnReasonsController],
  providers: [OrderReturnReasonsService],
})
export class OrderReturnReasonsModule {}
