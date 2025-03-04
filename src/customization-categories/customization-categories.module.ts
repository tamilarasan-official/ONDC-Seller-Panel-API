import { Module } from '@nestjs/common';
import { CustomizationCategoriesService } from './customization-categories.service';
import { CustomizationCategoriesController } from './customization-categories.controller';

@Module({
  controllers: [CustomizationCategoriesController],
  providers: [CustomizationCategoriesService],
})
export class CustomizationCategoriesModule {}
