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
import { UploadService } from 'src/shared/upload.service';
import { v4 as uuidv4 } from 'uuid';
import path from 'path';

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

    private readonly uploadService: UploadService,
  ) {}

  async create(
    createCategoryDto: CreateCategoryDto,
    file?: Express.Multer.File,
  ) {
    const { attributes, ...categoryData } = createCategoryDto;
    const category = this.categoryRepository.create(categoryData);

    if (file) {
      const s3Key = `icons/${Date.now()}-${uuidv4()}${path.extname(file.originalname)}`;
      const fileUrl = await this.uploadService.uploadFile(
        file.buffer,
        file.mimetype,
        s3Key,
      );
      category.icon = fileUrl;
    }

    const savedCategory = await this.categoryRepository.save(category);

    if (attributes && Array.isArray(attributes) && attributes.length > 0) {
      const categoryAttributes: CategoryAttribute[] = [];

      for (const attrId of attributes) {
        const attribute = await this.attributeRepository.findOne({
          where: { id: attrId },
        });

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
      where: { productCategories: { status: true } },
      relations: [
        'productCategories',
        'productCategories.parentCategory',
        'productCategories.children',
        'attributes',
        'attributes.attribute',
      ],
    });

    const formattedCategories = categories.map(
      ({ productCategories, ...category }) => {
        const parentCategories = productCategories.filter(
          (productCategory) => !productCategory.parentCategory,
        );

        return {
          ...category,
          categories: parentCategories,
        };
      },
    );

    return new ResponseDto(
      true,
      'Categories retrieved successfully',
      200,
      formattedCategories,
    );
  }

  async findAllMinimal() {
    // Only fetch essential fields
    const categories = await this.categoryRepository
      .createQueryBuilder('category')
      .select([
        'category.id',
        'category.name',
        'category.description',
        'category.icon'
      ])
      .orderBy('category.name', 'ASC')
      .getMany();
    
    return new ResponseDto(
      true,
      'Categories retrieved successfully',
      200,
      categories
    );
  }

  async findOne(id: number, store_id: number) {
    const category = await this.categoryRepository
      .createQueryBuilder('category')
      .leftJoinAndSelect('category.attributes', 'categoryAttributes')
      .leftJoinAndSelect('categoryAttributes.attribute', 'categoryAttribute')
      .where('category.id = :id', { id })
      .getOne();

    if (!category) {
      throw new NotFoundException(
        new ResponseDto(false, 'Category not found', 404),
      );
    }

    const parsedStoreId =
      store_id === undefined || store_id === null || Number.isNaN(Number(store_id))
        ? undefined
        : Number(store_id);

    const productCategoryQuery = this.productCategoryRepository
      .createQueryBuilder('productCategory')
      .leftJoinAndSelect('productCategory.parentCategory', 'parentCategory')
      .leftJoinAndSelect(
        'productCategory.attributes',
        'productCategoryAttributes',
      )
      .leftJoinAndSelect(
        'productCategoryAttributes.attribute',
        'productCategoryAttribute',
      )
      .leftJoin('productCategory.category', 'category')
      .where('category.id = :categoryId', { categoryId: id })
      .andWhere('productCategory.status = :status', { status: true });

    if (parsedStoreId) {
      productCategoryQuery.andWhere(
        '(productCategory.storeId IS NULL OR productCategory.storeId = :storeId)',
        { storeId: parsedStoreId },
      );
    } else {
      productCategoryQuery.andWhere('productCategory.storeId IS NULL');
    }

    const filteredProductCategories = await productCategoryQuery
      .orderBy('productCategory.sequence', 'ASC')
      .addOrderBy('productCategory.id', 'ASC')
      .getMany();

    const categoriesById = new Map<number, ProductCategory>();
    for (const pc of filteredProductCategories) {
      pc.children = [];
      categoriesById.set(pc.id, pc);
    }

    for (const pc of filteredProductCategories) {
      const parentId = pc.parentCategory?.id;
      if (parentId && categoriesById.has(parentId)) {
        categoriesById.get(parentId)!.children.push(pc);
      }
    }

    const categories = filteredProductCategories.filter((pc) => {
      const parentId = pc.parentCategory?.id;
      return !parentId || !categoriesById.has(parentId);
    });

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
      const s3Key = `icons/${Date.now()}-${uuidv4()}${path.extname(file.originalname)}`;
      const fileUrl = await this.uploadService.uploadFile(
        file.buffer,
        file.mimetype,
        s3Key,
      );
      category.icon = fileUrl;
    }

    const updatedCategory = await this.categoryRepository.save(category);

    if (
      updateCategoryDto.attributes &&
      Array.isArray(updateCategoryDto.attributes)
    ) {
      await this.categoryAttributeRepository.delete({ category: category });

      const cleanedAttributes = updateCategoryDto.attributes.filter(
        (id) => typeof id === 'number' && !isNaN(id) && id > 0,
      );
      if (cleanedAttributes.length > 0) {
        const categoryAttributes: CategoryAttribute[] = [];

        for (const attrId of updateCategoryDto.attributes) {
          const attribute = await this.attributeRepository.findOne({
            where: { id: attrId },
          });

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

  async deleteIcon(id: number) {
    const category = await this.categoryRepository.findOne({ where: { id } });
    if (!category)
      throw new NotFoundException(
        new ResponseDto(false, 'Category not found', 404),
      );

    if (category.icon) {
      category.icon = '';
      await this.categoryRepository.save(category);
    }

    return new ResponseDto(true, 'Icon deleted successfully', 200);
  }
}
