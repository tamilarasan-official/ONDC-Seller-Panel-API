import { Test, TestingModule } from '@nestjs/testing';
import { CustomizationCategoriesService } from './customization-categories.service';

describe('CustomizationCategoriesService', () => {
  let service: CustomizationCategoriesService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [CustomizationCategoriesService],
    }).compile();

    service = module.get<CustomizationCategoriesService>(
      CustomizationCategoriesService,
    );
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
