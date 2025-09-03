import { PartialType } from '@nestjs/mapped-types';
import { CreateCustomizationCategoryDto } from './create-customization-category.dto';

export class UpdateCustomizationCategoryDto extends PartialType(
  CreateCustomizationCategoryDto,
) {}
