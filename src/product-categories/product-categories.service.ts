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
import { ProductCategoryAttribute } from './entities/product-category-attribute.entity';
import { Attribute } from 'src/attributes/entities/attribute.entity';
import { Store } from 'src/stores/entities/store.entity';
import { DtoFactory } from 'src/shared/mappers/factory.util';
@Injectable()
export class ProductCategoriesService {
  constructor(
    @InjectRepository(ProductCategory)
    private readonly productCategoryRepository: Repository<ProductCategory>,

    @InjectRepository(Category)
    private readonly categoryRepository: Repository<Category>,

    @InjectRepository(ProductCategoryAttribute)
    private readonly productCategoryAttributeRepository: Repository<ProductCategoryAttribute>,

    @InjectRepository(Attribute)
    private readonly attributeRepository: Repository<Attribute>,

    @InjectRepository(Store)
    private readonly storeRepository: Repository<Store>,

    private readonly uploadService: UploadService,
  ) {}

  async create(
    createProductCategoryDto: CreateProductCategoryDto,
    file?: Express.Multer.File,
  ) {
    const { categoryId, parentCategoryId, attributes, storeId, ...restDto } =
      createProductCategoryDto;

    const category = await this.categoryRepository.findOne({
      where: { id: categoryId },
    });
    if (!category) {
      throw new BadRequestException(
        new ResponseDto(false, `Category ID ${categoryId} does not exist`, 400),
      );
    }

    let parentCategoryEntity: any;
    if (parentCategoryId) {
      parentCategoryEntity = await this.productCategoryRepository.findOne({
        where: { id: parentCategoryId },
      });
      if (!parentCategoryEntity) {
        throw new BadRequestException(
          new ResponseDto(
            false,
            `Parent Category ID ${parentCategoryId} does not exist`,
            400,
          ),
        );
      }
    }

    let store: Store | any;

    if (storeId) {
      store = await this.storeRepository.findOne({
        where: { id: storeId },
      });

      if (!store) {
        throw new BadRequestException(
          new ResponseDto(false, `Store ID ${storeId} does not exist`, 400),
        );
      }
    }

    const productCategory = this.productCategoryRepository.create({
      ...restDto,
      category: category,
      parentCategory: parentCategoryId ? parentCategoryEntity : null,
      store: store ? store : null,
    });

    if (file) {
      const s3Key = `categories/${categoryId}/sub-categories/${Date.now()}-${uuidv4()}${path.extname(file.originalname)}`;
      const fileUrl = await this.uploadService.uploadFile(
        file.buffer,
        file.mimetype,
        s3Key,
      );
      productCategory.icon = fileUrl;
    }

    const savedCategory =
      await this.productCategoryRepository.save(productCategory);

    if (attributes && Array.isArray(attributes) && attributes.length > 0) {
      const productCategoryAttributes: ProductCategoryAttribute[] = [];

      for (const attrId of attributes) {
        const attribute = await this.attributeRepository.findOne({
          where: { id: attrId },
        });

        if (!attribute) {
          throw new NotFoundException(
            new ResponseDto(false, 'Attribute not found', 404),
          );
        }

        const productCategoryAttribute =
          this.productCategoryAttributeRepository.create({
            productCategory: savedCategory,
            attribute: attribute,
          });

        productCategoryAttributes.push(productCategoryAttribute);
      }

      if (productCategoryAttributes.length > 0) {
        await this.productCategoryAttributeRepository.save(
          productCategoryAttributes,
        );
      }
    }

    return new ResponseDto(
      true,
      'Product category created successfully',
      201,
      savedCategory,
    );
  }

  async findAll(storeId?: number): Promise<ResponseDto<ProductCategory[]>> {
    const query = this.productCategoryRepository
      .createQueryBuilder('productCategory')
      .leftJoinAndSelect('productCategory.parentCategory', 'parentCategory')
      .leftJoinAndSelect('productCategory.products', 'products')
      .leftJoinAndSelect(
        'products.additional_information',
        'additional_information',
      )
      .leftJoinAndSelect('products.images', 'product_images')
      .leftJoinAndSelect('products.productConfigTimings', 'product_timings')
      .leftJoinAndSelect('productCategory.children', 'children')
      .leftJoinAndSelect('children.products', 'child_products')
      .leftJoinAndSelect(
        'child_products.additional_information',
        'child_additional_information',
      )
      .leftJoinAndSelect('child_products.images', 'child_product_images')
      .leftJoinAndSelect('child_products.productConfigTimings', 'child_product_timings')
      .leftJoinAndSelect('productCategory.store', 'store')
      .where('productCategory.parentCategoryId IS NULL');

    if (storeId) {
      query.andWhere('store.id = :storeId', { storeId });
    }

    const productCategories = await query.getMany();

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
      relations: [
        'parentCategory',
        'children',
        'children.products',
        'children.products.productConfigTimings',
        'attributes',
        'attributes.attribute',
        'products',
        'products.productConfigTimings',
      ],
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
  ) {
    const { categoryId, parentCategoryId, attributes, storeId, ...restDto } =
      updateProductCategoryDto;

    const productCategory = await this.productCategoryRepository.findOne({
      where: { id },
      relations: ['parentCategory', 'attributes'],
    });

    if (!productCategory) {
      throw new NotFoundException(
        new ResponseDto(false, `Product category with ID ${id} not found`, 404),
      );
    }

    let parentCategoryEntity: ProductCategory | null = null;
    if (parentCategoryId) {
      parentCategoryEntity = await this.productCategoryRepository.findOne({
        where: { id: parentCategoryId },
      });
      if (!parentCategoryEntity) {
        throw new BadRequestException(
          new ResponseDto(
            false,
            `Parent Category ID ${parentCategoryId} does not exist`,
            400,
          ),
        );
      }
    }

    Object.assign(productCategory, restDto);

    if (categoryId) {
      const category = await this.categoryRepository.findOne({
        where: { id: categoryId },
      });

      if (!category) {
        throw new BadRequestException(
          new ResponseDto(
            false,
            `Category ID ${categoryId} does not exist`,
            400,
          ),
        );
      }

      productCategory.category = category;
    }

    if (storeId) {
      const store = await this.storeRepository.findOne({
        where: { id: storeId },
      });
      if (!store) {
        throw new BadRequestException(
          new ResponseDto(false, `Store ID ${storeId} does not exist`, 400),
        );
      }
      productCategory.store = store;
    }

    await this.productCategoryRepository.save(productCategory);

    const updatedCategory = await this.productCategoryRepository.findOne({
      where: { id: id },
      relations: ['parentCategory', 'attributes'],
    });

    if (!updatedCategory) {
      throw new NotFoundException(
        new ResponseDto(false, `Product category with ID ${id} not found`, 404),
      );
    }

    if (file && updatedCategory) {
      const s3Key = `categories/${categoryId}/sub-categories/${Date.now()}-${uuidv4()}${path.extname(file.originalname)}`;
      const fileUrl = await this.uploadService.uploadFile(
        file.buffer,
        file.mimetype,
        s3Key,
      );
      updatedCategory.icon = fileUrl;
    }

    if (updatedCategory) {
      if (parentCategoryEntity) {
        updatedCategory.parentCategory = parentCategoryEntity;
      }

      await this.productCategoryRepository.save(updatedCategory);
    }

    if (attributes && Array.isArray(attributes)) {
      await this.productCategoryAttributeRepository.delete({
        productCategory: { id: id },
      });

      const cleanedAttributes = attributes.filter(
        (id) => typeof id === 'number' && !isNaN(id) && id > 0,
      );
      if (cleanedAttributes.length > 0) {
        const productCategoryAttributes: ProductCategoryAttribute[] = [];

        for (const attrId of attributes) {
          const attribute = await this.attributeRepository.findOne({
            where: { id: attrId },
          });

          if (!attribute) {
            throw new NotFoundException(
              new ResponseDto(false, 'Attribute not found', 404),
            );
          }

          const productCategoryAttribute =
            this.productCategoryAttributeRepository.create({
              productCategory: updatedCategory,
              attribute: attribute,
            });

          productCategoryAttributes.push(productCategoryAttribute);
        }

        if (productCategoryAttributes.length > 0) {
          await this.productCategoryAttributeRepository.save(
            productCategoryAttributes,
          );
        }
      }
    }

    const categoryData = await this.productCategoryRepository.findOne({
      where: { id: id },
      relations: ['attributes', 'attributes.attribute'],
    });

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

  async deleteIcon(id: number): Promise<ResponseDto<string>> {
    const productCategory = await this.productCategoryRepository.findOne({
      where: { id },
    });

    if (!productCategory) {
      throw new NotFoundException(
        new ResponseDto(false, `Product category with ID ${id} not found`, 404),
      );
    }

    if (productCategory.icon) {
      productCategory.icon = '';
      await this.productCategoryRepository.save(productCategory);
    }

    return new ResponseDto(true, 'Icon deleted successfully', 200);
  }
}
