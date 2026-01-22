import { Test, TestingModule } from '@nestjs/testing';
import { ExotelService } from './exotel.service';

describe('ExotelService', () => {
  let service: ExotelService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [ExotelService],
    }).compile();

    service = module.get<ExotelService>(ExotelService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
