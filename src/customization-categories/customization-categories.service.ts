import { Injectable } from '@nestjs/common';
import { CreateCustomizationCategoryDto } from './dto/create-customization-category.dto';
import { UpdateCustomizationCategoryDto } from './dto/update-customization-category.dto';

@Injectable()
export class CustomizationCategoriesService {
  create(createCustomizationCategoryDto: CreateCustomizationCategoryDto) {
    return 'This action adds a new customizationCategory';
  }

  findAll() {
    return `This action returns all customizationCategories`;
  }

  findOne(id: number) {
    return `This action returns a #${id} customizationCategory`;
  }

  update(id: number, updateCustomizationCategoryDto: UpdateCustomizationCategoryDto) {
    return `This action updates a #${id} customizationCategory`;
  }

  remove(id: number) {
    return `This action removes a #${id} customizationCategory`;
  }
}
