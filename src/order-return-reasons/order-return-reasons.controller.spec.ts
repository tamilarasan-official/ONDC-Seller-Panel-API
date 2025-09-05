import { Test, TestingModule } from '@nestjs/testing';
import { OrderReturnReasonsController } from './order-return-reasons.controller';
import { OrderReturnReasonsService } from './order-return-reasons.service';

describe('OrderReturnReasonsController', () => {
  let controller: OrderReturnReasonsController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [OrderReturnReasonsController],
      providers: [OrderReturnReasonsService],
    }).compile();

    controller = module.get<OrderReturnReasonsController>(
      OrderReturnReasonsController,
    );
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
