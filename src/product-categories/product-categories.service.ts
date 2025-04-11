import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { ProductCategory } from './entities/product-category.entity';
import { CreateProductCategoryDto } from './dto/create-product-category.dto';
import { UpdateProductCategoryDto } from './dto/update-product-category.dto';
import { ResponseDto } from 'src/shared/response.dto';
import { Category } from 'src/category/entities/category.entity';
import { v4 as uuidv4 } from 'uuid';
import path from 'path';
import { UploadService } from 'src/shared/upload.service';
@Injectable()
export class ProductCategoriesService {
  constructor(
    @InjectRepository(ProductCategory)
    private readonly productCategoryRepository: Repository<ProductCategory>,

    @InjectRepository(Category)
    private readonly categoryRepository: Repository<Category>,

    private readonly uploadService: UploadService,
  ) {}

  async create(
    createProductCategoryDto: CreateProductCategoryDto,
    file?: Express.Multer.File,
  ): Promise<ResponseDto<ProductCategory>> {
    const { categoryId, parentCategory } = createProductCategoryDto;
  
    if (categoryId) {
      const category = await this.categoryRepository.findOne({ where: { id: categoryId } });
      if (!category) {
        throw new BadRequestException(
          new ResponseDto(false, `Category ID ${categoryId} does not exist`, 400),
        );
      }
    }
  
    let parentCategoryEntity: ProductCategory | null = null;
    if (parentCategory?.id) {
      parentCategoryEntity = await this.productCategoryRepository.findOne({ where: { id: parentCategory.id } });
      if (!parentCategoryEntity) {
        throw new BadRequestException(
          new ResponseDto(false, `Parent Category ID ${parentCategory.id} does not exist`, 400),
        );
      }
    }
  
    const productCategory = this.productCategoryRepository.create({
      ...createProductCategoryDto,
      category: categoryId ? { id: categoryId } : undefined,  
      parentCategory: parentCategoryEntity ?? undefined, 
    });
  
    if (file) {
      const s3Key = `categories/${categoryId}/sub-categories/${Date.now()}-${uuidv4()}${path.extname(file.originalname)}`;
      const fileUrl = await this.uploadService.uploadFile(file.buffer, file.mimetype, s3Key);
      productCategory.icon = fileUrl;
    }
  
    const savedCategory = await this.productCategoryRepository.save(productCategory);

    const categoryData = await this.productCategoryRepository.findOne({ where: {id: savedCategory.id}});

    if (!categoryData) {
      throw new NotFoundException(
        new ResponseDto(false, `Product category with ID ${savedCategory.id} not found`, 404),
      );
    }

    return new ResponseDto(true, 'Product category created successfully', 201, categoryData);
  }
  

  async findAll(): Promise<ResponseDto<ProductCategory[]>> {
    const productCategories = await this.productCategoryRepository.find({
      where: { parentCategory: IsNull() },
      relations: ['parentCategory', 'children'],
    });
    return new ResponseDto(
      true,
      'Product categories retrieved successfully',
      200,
      productCategories,
    );
  }

  async findOne(id: number): Promise<ResponseDto<ProductCategory>> {
    const productCategory = await this.productCategoryRepository.findOne({
      where: { id },
      relations: ['parentCategory', 'children'],
    });
    if (!productCategory) {
      throw new NotFoundException(
        new ResponseDto(false, `Product category with ID ${id} not found`, 404),
      );
    }
    return new ResponseDto(
      true,
      'Product category retrieved successfully',
      200,
      productCategory,
    );
  }

  async update(
    id: number,
    updateProductCategoryDto: UpdateProductCategoryDto,
    file?: Express.Multer.File,
  ): Promise<ResponseDto<ProductCategory>> {
    const { categoryId, parentCategory } = updateProductCategoryDto;
  
    let category: Category | undefined = undefined;
    if (categoryId) {
      const foundCategory = await this.categoryRepository.findOne({ where: { id: categoryId } });
      if (!foundCategory) {
        throw new BadRequestException(
          new ResponseDto(false, `Category ID ${categoryId} does not exist`, 400),
        );
      }
      category = foundCategory;
    }
  
    let parentCategoryEntity: ProductCategory | null = null;
    if (parentCategory?.id) {
      parentCategoryEntity = await this.productCategoryRepository.findOne({ where: { id: parentCategory.id } });
      if (!parentCategoryEntity) {
        throw new BadRequestException(
          new ResponseDto(false, `Parent Category ID ${parentCategory.id} does not exist`, 400),
        );
      }
    }
  
    await this.productCategoryRepository.update(id, {
      ...updateProductCategoryDto,
      category: category ?? undefined,
      parentCategory: parentCategoryEntity ?? undefined,
    });

    const updatedCategory = await this.findOne(id);
    
    
    if (file && updatedCategory.data) {
      const s3Key = `categories/${categoryId}/sub-categories/${Date.now()}-${uuidv4()}${path.extname(file.originalname)}`;
      const fileUrl = await this.uploadService.uploadFile(file.buffer, file.mimetype, s3Key);
      updatedCategory.data.icon = fileUrl;
    }

    if (updatedCategory.data) {
      await this.productCategoryRepository.save(updatedCategory.data);
    }

    const categoryData = await this.productCategoryRepository.findOne({ where: {id: id}});

    if (!categoryData) {
      throw new NotFoundException(
        new ResponseDto(false, `Product category with ID ${id} not found`, 404),
      );
    }
    
    return new ResponseDto(
      true,
      'Product category updated successfully',
      200,
      categoryData,
    );
  }
  

  async remove(id: number): Promise<ResponseDto<string>> {
    const productCategory = await this.productCategoryRepository.findOne({
      where: { id },
    });
    if (!productCategory) {
      throw new NotFoundException(
        new ResponseDto(false, `Product category with ID ${id} not found`, 404),
      );
    }
    await this.productCategoryRepository.remove(productCategory);
    return new ResponseDto(
      true,
      'Product category removed successfully',
      200,
      `Category with ID ${id} deleted`,
    );
  }
}
