import { Injectable } from '@nestjs/common';
import { CreateCustomizationCategoryDto } from './dto/create-customization-category.dto';
import { UpdateCustomizationCategoryDto } from './dto/update-customization-category.dto';
import { InjectRepository } from '@nestjs/typeorm';
import { CustomizationCategory } from './entities/customization-category.entity';
import { Repository } from 'typeorm';
import { CustomizationCategoryConfig } from './entities/customization-category-config.entity';
import { ResponseDto } from 'src/shared/response.dto';
import { DtoFactory } from 'src/shared/mappers/factory.util';

@Injectable()
export class CustomizationCategoriesService {
  constructor(
    @InjectRepository(CustomizationCategory)
    private readonly customizationCategoryRepository: Repository<CustomizationCategory>,

    @InjectRepository(CustomizationCategoryConfig)
    private readonly customizationCategoryConfigRepository: Repository<CustomizationCategoryConfig>,
  ) {}

  async create(createCustomizationCategoryDto: CreateCustomizationCategoryDto) {
    const existingCategoryCount =
      await this.customizationCategoryRepository.count();

    const customizationCategory = this.customizationCategoryRepository.create(
      createCustomizationCategoryDto,
    );

    const savedCategory = await this.customizationCategoryRepository.save(
      customizationCategory,
    );

    const customizationCategoryConfig =
      this.customizationCategoryConfigRepository.create({
        customization_category: savedCategory,
        field_type: createCustomizationCategoryDto.field_type,
        minimum: createCustomizationCategoryDto.minimum,
        maximum: createCustomizationCategoryDto.maximum,
        sequence: existingCategoryCount + 1,
      });

    await this.customizationCategoryConfigRepository.save(
      customizationCategoryConfig,
    );

    savedCategory.config = customizationCategoryConfig;
    await this.customizationCategoryRepository.save(savedCategory);

    const result = await this.customizationCategoryRepository.findOne({
      where: { id: savedCategory.id },
      relations: ['config'],
    });

    return new ResponseDto(
      true,
      'Customization category created successfully',
      201,
      result,
    );
  }

  async findAll(page, limit) {
    const [results, total] =
      await this.customizationCategoryRepository.findAndCount({
        relations: ['config'],
        skip: (page - 1) * limit,
        take: limit,
        order: {
          id: 'DESC',
        },
      });

    if (!results.length) {
      return new ResponseDto(true, 'No categories found', 200, []);
    }

    const categoryList = DtoFactory.customizationCategoryListDtoArray(results);
    return new ResponseDto(true, 'Categories retrieved successfully', 200, {
      categories: categoryList,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    });
  }

  async findOne(id: number) {
    const customizationCategory =
      await this.customizationCategoryRepository.findOne({
        where: { id },
        relations: ['config'],
      });

    if (!customizationCategory) {
      return new ResponseDto(
        false,
        'Customization category not found',
        404,
        [],
      );
    }

    const customizationCategoryDto = DtoFactory.customizationCategoryListDto(
      customizationCategory,
    );
    return new ResponseDto(
      true,
      'Customization category retrieved successfully',
      200,
      customizationCategoryDto,
    );
  }

  async update(
    id: number,
    updateCustomizationCategoryDto: UpdateCustomizationCategoryDto,
  ) {
    const customizationCategory =
      await this.customizationCategoryRepository.findOne({
        where: { id },
        relations: ['config'],
      });

    if (!customizationCategory) {
      return new ResponseDto(
        false,
        'Customization category not found',
        404,
        [],
      );
    }

    const updatedCustomizationCategory =
      this.customizationCategoryRepository.merge(
        customizationCategory,
        updateCustomizationCategoryDto,
      );

    await this.customizationCategoryRepository.save(
      updatedCustomizationCategory,
    );

    const config = customizationCategory.config;
    config.field_type =
      updateCustomizationCategoryDto.field_type ?? config.field_type;
    config.minimum = updateCustomizationCategoryDto.minimum ?? config.minimum;
    config.maximum = updateCustomizationCategoryDto.maximum ?? config.maximum;
    config.sequence =
      updateCustomizationCategoryDto.sequence ?? config.sequence;

    await this.customizationCategoryConfigRepository.save(config);

    const updatedCategory = await this.customizationCategoryRepository.findOne({
      where: { id: updatedCustomizationCategory.id },
      relations: ['config'],
    });

    if (!updatedCategory) {
      return new ResponseDto(
        false,
        'Updated customization category not found',
        404,
        [],
      );
    }
    const customizationCategoryDto =
      DtoFactory.customizationCategoryListDto(updatedCategory);
    return new ResponseDto(
      true,
      'Customization category updated successfully',
      200,
      customizationCategoryDto,
    );
  }

  async remove(id: number) {
    const customizationCategory =
      await this.customizationCategoryRepository.findOne({
        where: { id },
      });

    if (!customizationCategory) {
      return new ResponseDto(
        false,
        'Customization category not found',
        404,
        [],
      );
    }

    await this.customizationCategoryRepository.delete(id);
    return new ResponseDto(
      true,
      'Customization category deleted successfully',
      200,
      [],
    );
  }
}
