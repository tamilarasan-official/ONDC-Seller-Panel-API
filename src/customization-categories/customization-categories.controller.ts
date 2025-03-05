import { Controller, Get, Post, Body, Patch, Param, Delete } from '@nestjs/common';
import { CustomizationCategoriesService } from './customization-categories.service';
import { CreateCustomizationCategoryDto } from './dto/create-customization-category.dto';
import { UpdateCustomizationCategoryDto } from './dto/update-customization-category.dto';

@Controller('customization-categories')
export class CustomizationCategoriesController {
  constructor(private readonly customizationCategoriesService: CustomizationCategoriesService) {}

  @Post()
  create(@Body() createCustomizationCategoryDto: CreateCustomizationCategoryDto) {
    return this.customizationCategoriesService.create(createCustomizationCategoryDto);
  }

  @Get()
  findAll() {
    return this.customizationCategoriesService.findAll();
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.customizationCategoriesService.findOne(+id);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() updateCustomizationCategoryDto: UpdateCustomizationCategoryDto) {
    return this.customizationCategoriesService.update(+id, updateCustomizationCategoryDto);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.customizationCategoriesService.remove(+id);
  }
}
