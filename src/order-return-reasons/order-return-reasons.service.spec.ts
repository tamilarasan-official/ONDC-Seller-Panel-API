import { Test, TestingModule } from '@nestjs/testing';
import { OrderReturnReasonsService } from './order-return-reasons.service';

describe('OrderReturnReasonsService', () => {
  let service: OrderReturnReasonsService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [OrderReturnReasonsService],
    }).compile();

    service = module.get<OrderReturnReasonsService>(OrderReturnReasonsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
