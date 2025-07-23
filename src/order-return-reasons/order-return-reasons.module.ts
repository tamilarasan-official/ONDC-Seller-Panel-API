import { Module } from '@nestjs/common';
import { OrderReturnReasonsService } from './order-return-reasons.service';
import { OrderReturnReasonsController } from './order-return-reasons.controller';
import { TypeOrmModule } from '@nestjs/typeorm';
import { OrderReturnReason } from './entities/order-return-reason.entity';

@Module({
  imports: [TypeOrmModule.forFeature([OrderReturnReason])], // Add your entities here if using TypeOrmModule
  controllers: [OrderReturnReasonsController],
  providers: [OrderReturnReasonsService],
  exports: [OrderReturnReasonsService], // Export the service if needed in other modules
})
export class OrderReturnReasonsModule {}
