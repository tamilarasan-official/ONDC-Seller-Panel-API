import { Injectable, NotFoundException } from '@nestjs/common';
import { CreateCategoryDto } from './dto/create-category.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Category } from './entities/category.entity';
import { ResponseDto } from 'src/shared/response.dto';
import { ProductCategory } from 'src/product-categories/entities/product-category.entity';
import { CategoryAttribute } from './entities/category-attribute.entity';
import { Attribute } from 'src/attributes/entities/attribute.entity';

@Injectable()
export class CategoryService {
  constructor(
    @InjectRepository(Category)
    private readonly categoryRepository: Repository<Category>,

    @InjectRepository(ProductCategory)
    private readonly productCategoryRepository: Repository<ProductCategory>,

    @InjectRepository(CategoryAttribute)
    private readonly categoryAttributeRepository: Repository<CategoryAttribute>,

    @InjectRepository(Attribute)
    private readonly attributeRepository: Repository<Attribute>,
  ) {}

  async create(
    createCategoryDto: CreateCategoryDto,
    file?: Express.Multer.File,
  ) {
    const { attributes, ...categoryData } = createCategoryDto;
    const category = this.categoryRepository.create(categoryData);

    if (file) {
      category.icon = `icons/${file.filename}`;
    }

    const savedCategory = await this.categoryRepository.save(category);

    if (attributes && Array.isArray(attributes) && attributes.length > 0) {
      const categoryAttributes: CategoryAttribute[] = [];
  
      for (const attrId of attributes) {
        const attribute = await this.attributeRepository.findOne({ where: { id: attrId } });
  
        if (!attribute) {
          throw new NotFoundException(
            new ResponseDto(false, 'Attribute not found', 404),
          );
        }
  
        const categoryAttribute = this.categoryAttributeRepository.create({
          category: savedCategory,
          attribute: attribute,
        });
  
        categoryAttributes.push(categoryAttribute);
      }
  
      if (categoryAttributes.length > 0) {
        await this.categoryAttributeRepository.save(categoryAttributes);
      }
    }

    return new ResponseDto<Category>(
      true,
      'Category created successfully',
      201,
      savedCategory,
    );
  }

  async findAll() {
    const categories = await this.categoryRepository.find({
      relations: [
        'productCategories',
        'productCategories.parentCategory',
        'productCategories.children',
        'categoryAttributes',
        'categoryAttributes.attribute',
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
        'categoryAttributes',
        'categoryAttributes.attribute',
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

    if (updateCategoryDto.attributes && Array.isArray(updateCategoryDto.attributes)) {
      // Delete existing category attributes
      await this.categoryAttributeRepository.delete({ category: category });
  
      const categoryAttributes: CategoryAttribute[] = [];
  
      for (const attrId of updateCategoryDto.attributes) {
        const attribute = await this.attributeRepository.findOne({ where: { id: attrId } });
  
        if (!attribute) {
          throw new NotFoundException(
            new ResponseDto(false, 'Attribute not found', 404),
          );
        }
  
        const categoryAttribute = this.categoryAttributeRepository.create({
          category: category,
          attribute: attribute,
        });
  
        categoryAttributes.push(categoryAttribute);
      }
  
      if (categoryAttributes.length > 0) {
        await this.categoryAttributeRepository.save(categoryAttributes);
      }
    }
    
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
