import { Test, TestingModule } from '@nestjs/testing';
import { OrderCancelReasonsService } from './order-cancel-reasons.service';

describe('OrderCancelReasonsService', () => {
  let service: OrderCancelReasonsService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [OrderCancelReasonsService],
    }).compile();

    service = module.get<OrderCancelReasonsService>(OrderCancelReasonsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
