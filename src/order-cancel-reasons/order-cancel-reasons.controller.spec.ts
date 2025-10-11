import { Test, TestingModule } from '@nestjs/testing';
import { OrderCancelReasonsController } from './order-cancel-reasons.controller';
import { OrderCancelReasonsService } from './order-cancel-reasons.service';

describe('OrderCancelReasonsController', () => {
  let controller: OrderCancelReasonsController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [OrderCancelReasonsController],
      providers: [OrderCancelReasonsService],
    }).compile();

    controller = module.get<OrderCancelReasonsController>(
      OrderCancelReasonsController,
    );
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
