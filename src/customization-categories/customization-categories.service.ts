import { Injectable } from '@nestjs/common';
import { CreateCustomizationCategoryDto } from './dto/create-customization-category.dto';
import { UpdateCustomizationCategoryDto } from './dto/update-customization-category.dto';
import { InjectRepository } from '@nestjs/typeorm';
import { CustomizationCategory } from './entities/customization-category.entity';
import { Repository } from 'typeorm';
import { CustomizationCategoryConfig } from './entities/customization-category-config.entity';
import { ResponseDto } from 'src/shared/response.dto';
import { DtoFactory } from 'src/shared/mappers/factory.util';
import { Product } from 'src/products/entities/product.entity';

@Injectable()
export class CustomizationCategoriesService {
  constructor(
    @InjectRepository(CustomizationCategory)
    private readonly customizationCategoryRepository: Repository<CustomizationCategory>,

    @InjectRepository(CustomizationCategoryConfig)
    private readonly customizationCategoryConfigRepository: Repository<CustomizationCategoryConfig>,

    @InjectRepository(Product)
    private readonly productRepository: Repository<Product>,
  ) {}

  async create(createCustomizationCategoryDto: CreateCustomizationCategoryDto) {
    const existingCategoryCount =
      await this.customizationCategoryRepository.count();

    const { product_id, field_type, minimum, maximum, ...restDto } =
      createCustomizationCategoryDto;

    const product = await this.productRepository.findOne({
      where: { id: product_id },
    });

    if (!product) {
      return new ResponseDto(false, 'Product not found', 404);
    }

    const customizationCategory = this.customizationCategoryRepository.create({
      ...restDto,
      product,
    });

    const savedCategory = await this.customizationCategoryRepository.save(
      customizationCategory,
    );

    const customizationCategoryConfig =
      this.customizationCategoryConfigRepository.create({
        customization_category: savedCategory,
        field_type,
        minimum,
        maximum,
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
    const customizationCategory = await this.customizationCategoryRepository
      .createQueryBuilder('customizationCategory')
      .leftJoinAndSelect('customizationCategory.config', 'config')
      .leftJoinAndSelect(
        'customizationCategory.addons',
        'addons',
        'addons.is_deleted = false',
      )
      .leftJoinAndSelect('addons.addon', 'productAddon')
      .where('customizationCategory.id = :id', { id })
      .getOne();

    if (!customizationCategory) {
      return new ResponseDto(false, 'Customization category not found', 404);
    }

    return new ResponseDto(
      true,
      'Customization category retrieved successfully',
      200,
      customizationCategory,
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
      return new ResponseDto(false, 'Customization category not found', 404);
    }

    const { field_type, minimum, maximum, ...restDto } =
      updateCustomizationCategoryDto;

    Object.assign(customizationCategory, restDto);

    await this.customizationCategoryRepository.save(customizationCategory);

    const existingConfig = customizationCategory.config;

    if (field_type !== undefined) {
      existingConfig.field_type = field_type;
    }
    if (minimum !== undefined) {
      existingConfig.minimum = minimum;
    }
    if (maximum !== undefined) {
      existingConfig.maximum = maximum;
    }

    await this.customizationCategoryConfigRepository.save(existingConfig);

    const updatedCategory = await this.customizationCategoryRepository.findOne({
      where: { id: id },
      relations: ['config'],
    });

    if (!updatedCategory) {
      return new ResponseDto(false, 'Category not found', 404);
    }

    const customizationCategoryDto =
      DtoFactory.customizationCategoryListDto(updatedCategory);

    return new ResponseDto(
      true,
      'Category updated successfully',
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
      return new ResponseDto(false, 'Customization category not found', 404);
    }

    await this.customizationCategoryRepository.delete(id);
    return new ResponseDto(true, 'Category deleted successfully', 200);
  }
}
