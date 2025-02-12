import { Injectable, NotFoundException } from '@nestjs/common';
import { CreateCategoryDto } from './dto/create-category.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Category } from './entities/category.entity';
import { ResponseDto } from 'src/shared/response.dto';
import { ProductCategory } from 'src/product-categories/entities/product-category.entity';

@Injectable()
export class CategoryService {
  constructor(
    @InjectRepository(Category)
    private readonly categoryRepository: Repository<Category>,

    @InjectRepository(ProductCategory)
    private readonly productCategoryRepository: Repository<ProductCategory>,
  ) {}

  async create(
    createCategoryDto: CreateCategoryDto,
    file?: Express.Multer.File,
  ) {
    const category = this.categoryRepository.create(createCategoryDto);

    if (file) {
      category.icon = `icons/${file.filename}`;
    }

    const categoryData = await this.categoryRepository.save(category);
    return new ResponseDto<Category>(
      true,
      'Category created successfully',
      201,
      categoryData,
    );
  }

  async findAll() {
    const categories = await this.categoryRepository.find({
      relations: [
        'productCategories',
        'productCategories.parentCategory',
        'productCategories.children',
      ],
    });
  
    const formattedCategories = categories.map(({ productCategories, ...category }) => {
      const parentCategories = productCategories.filter(
        (productCategory) => !productCategory.parentCategory,
      );
  
      return {
        ...category, 
        categories: parentCategories,
      };
    });
  
    return new ResponseDto(
      true,
      'Categories retrieved successfully',
      200,
      formattedCategories,
    );
  }
  

  async findOne(id: number) {
    const category = await this.categoryRepository.findOne({
      where: { id },
      relations: [
        'productCategories',
        'productCategories.parentCategory',
        'productCategories.children',
      ],
    });

    if (!category) {
      throw new NotFoundException(
        new ResponseDto(false, 'Category not found', 404),
      );
    }

    const categories = category.productCategories.filter(
      (productCategory) => !productCategory.parentCategory,
    );

    const { productCategories, ...formattedResponse } = {
      ...category,
      categories,
    };

    return new ResponseDto<typeof formattedResponse>(
      true,
      'Category retrieved successfully',
      200,
      formattedResponse,
    );
  }

  async update(
    id: number,
    updateCategoryDto: UpdateCategoryDto,
    file?: Express.Multer.File,
  ) {
    const category = await this.categoryRepository.findOne({ where: { id } });
    if (!category)
      throw new NotFoundException(
        new ResponseDto(false, 'Category not found', 404),
      );

    Object.assign(category, updateCategoryDto);

    if (file) {
      category.icon = `icons/${file.filename}`;
    }

    const updatedCategory = await this.categoryRepository.save(category);
    return new ResponseDto<Category>(
      true,
      'Category updated successfully',
      200,
      updatedCategory,
    );
  }

  async remove(id: number) {
    const category = await this.categoryRepository.findOne({ where: { id } });
    if (!category)
      throw new NotFoundException(
        new ResponseDto(false, 'Category not found', 404),
      );

    await this.categoryRepository.remove(category);
    return new ResponseDto(true, 'Category deleted successfully', 200);
  }
}
