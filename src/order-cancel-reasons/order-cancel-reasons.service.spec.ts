import { Test, TestingModule } from '@nestjs/testing';
import { OrderCancelReasonsService } from './order-cancel-reasons.service';
import { getRepositoryToken } from '@nestjs/typeorm';
import { OrderCancelReason } from './entities/order-cancel-reason.entity';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { OutboundSyncQueueService } from 'src/outbound-sync/outbound-sync.queue.service';

describe('OrderCancelReasonsService', () => {
  let service: OrderCancelReasonsService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OrderCancelReasonsService,
        {
          provide: getRepositoryToken(OrderCancelReason),
          useValue: {},
        },
        {
          provide: HttpService,
          useValue: { post: jest.fn(), patch: jest.fn(), delete: jest.fn() },
        },
        {
          provide: OutboundSyncQueueService,
          useValue: {
            isEnabled: () => false,
            enqueueOutboundJob: jest.fn(),
          },
        },
        {
          provide: ConfigService,
          useValue: { get: jest.fn(() => undefined) },
        },
      ],
    }).compile();

    service = module.get<OrderCancelReasonsService>(OrderCancelReasonsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
