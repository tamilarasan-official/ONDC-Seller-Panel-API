import { Test, TestingModule } from '@nestjs/testing';
import { CustomizationCategoriesController } from './customization-categories.controller';
import { CustomizationCategoriesService } from './customization-categories.service';

describe('CustomizationCategoriesController', () => {
  let controller: CustomizationCategoriesController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [CustomizationCategoriesController],
      providers: [CustomizationCategoriesService],
    }).compile();

    controller = module.get<CustomizationCategoriesController>(
      CustomizationCategoriesController,
    );
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
