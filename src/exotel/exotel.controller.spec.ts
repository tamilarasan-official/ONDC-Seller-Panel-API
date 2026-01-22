import { Test, TestingModule } from '@nestjs/testing';
import { ExotelController } from './exotel.controller';
import { ExotelService } from './exotel.service';

describe('ExotelController', () => {
  let controller: ExotelController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [ExotelController],
      providers: [ExotelService],
    }).compile();

    controller = module.get<ExotelController>(ExotelController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
