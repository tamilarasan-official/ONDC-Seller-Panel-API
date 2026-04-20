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

    // Automatically assign sequence: scoped by parent category
    // Main categories (no parent) have sequence scoped to main categories only
    // Sub-categories have sequence scoped to siblings within the same parent
    let sequenceQuery = this.productCategoryRepository
      .createQueryBuilder('productCategory')
      .select('MAX(productCategory.sequence)', 'maxSequence');
    
    if (parentCategoryId) {
      // For sub-categories: get max sequence among siblings (same parent)
      sequenceQuery.where('productCategory.parentCategoryId = :parentId', {
        parentId: parentCategoryId,
      });
    } else {
      // For main categories: get max sequence among main categories only
      sequenceQuery.where('productCategory.parentCategoryId IS NULL');
    }
    
    const maxSequenceResult = await sequenceQuery.getRawOne();
    const maxSequence = maxSequenceResult?.maxSequence || 0;
    const sequenceValue = maxSequence + 1;

    const productCategory = this.productCategoryRepository.create({
      ...restDto,
      category: category,
      parentCategory: parentCategoryId ? parentCategoryEntity : null,
      store: store ? store : null,
      sequence: sequenceValue,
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
      .leftJoinAndSelect('products.variants', 'product_variants')
      .leftJoinAndSelect('products.images', 'product_images')
      .leftJoinAndSelect('products.productConfigTimings', 'product_timings')
      .leftJoinAndSelect('productCategory.children', 'children')
      .leftJoinAndSelect('children.products', 'child_products')
      .leftJoinAndSelect(
        'child_products.additional_information',
        'child_additional_information',
      )
      .leftJoinAndSelect('child_products.variants', 'child_product_variants')
      .leftJoinAndSelect('child_products.images', 'child_product_images')
      .leftJoinAndSelect('child_products.productConfigTimings', 'child_product_timings')
      .leftJoinAndSelect('productCategory.store', 'store')
      .where('productCategory.parentCategoryId IS NULL');

    if (storeId) {
      query.andWhere('store.id = :storeId', { storeId });
    }

    query.orderBy('productCategory.sequence', 'ASC')
         .addOrderBy('productCategory.id', 'ASC');

    const productCategories = await query.getMany();

    // Sort children by sequence for each product category
    productCategories.forEach((category) => {
      if (storeId && category.store?.name) {
        (category as any).storeName = category.store.name;
      }
      delete (category as any).store;
      if (category.children && category.children.length > 0) {
        category.children.sort((a, b) => {
          if (a.sequence !== b.sequence) {
            return a.sequence - b.sequence;
          }
          return a.id - b.id;
        });
      }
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
      order: {
        children: {
          sequence: 'ASC',
          id: 'ASC',
        },
      },
    });

    if (!productCategory) {
      throw new NotFoundException(
        new ResponseDto(false, `Product category with ID ${id} not found`, 404),
      );
    }

    // Manually sort children by sequence if order didn't work
    if (productCategory.children && productCategory.children.length > 0) {
      productCategory.children.sort((a, b) => {
        if (a.sequence !== b.sequence) {
          return a.sequence - b.sequence;
        }
        return a.id - b.id;
      });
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

  async updateSequence(items: { id: number; sequence: number }[]): Promise<ResponseDto<ProductCategory[]>> {
    if (!items || items.length === 0) {
      throw new BadRequestException(
        new ResponseDto(false, 'Items array cannot be empty', 400),
      );
    }

    // Validate all categories exist and group by parent scope
    const categoryMap = new Map<number, ProductCategory>();
    const scopeMap = new Map<string, ProductCategory[]>(); // parentKey -> categories in that scope
    
    for (const item of items) {
      const productCategory = await this.productCategoryRepository.findOne({
        where: { id: item.id },
        relations: ['parentCategory'],
      });

      if (!productCategory) {
        throw new NotFoundException(
          new ResponseDto(false, `Product category with ID ${item.id} not found`, 404),
        );
      }

      categoryMap.set(item.id, productCategory);
      
      // Group by parent scope (main categories vs sub-categories under same parent)
      const parentKey = productCategory.parentCategory?.id?.toString() || 'null';
      if (!scopeMap.has(parentKey)) {
        scopeMap.set(parentKey, []);
      }
      scopeMap.get(parentKey)!.push(productCategory);
    }

    // Process each scope independently (main categories and each parent's sub-categories)
    const updatedCategories: ProductCategory[] = [];
    
    for (const [parentKey, categoriesInScope] of scopeMap.entries()) {
      const parentId = parentKey === 'null' ? null : parseInt(parentKey);
      
      // Get all categories in this scope from database (not just the ones being updated)
      const allCategoriesInScope = await this.productCategoryRepository.find({
        where: parentId 
          ? { parentCategory: { id: parentId } }
          : { parentCategory: IsNull() },
        order: { sequence: 'ASC', id: 'ASC' },
      });

      // Create a map of update targets: id -> new sequence
      const updateMap = new Map<number, number>();
      for (const item of items) {
        const category = categoryMap.get(item.id);
        if (category) {
          const categoryParentKey = category.parentCategory?.id?.toString() || 'null';
          if (categoryParentKey === parentKey) {
            updateMap.set(item.id, item.sequence);
          }
        }
      }

      // Sort updates by target sequence to process in order
      const sortedUpdates = Array.from(updateMap.entries())
        .map(([id, sequence]) => ({ id, sequence }))
        .sort((a, b) => a.sequence - b.sequence);

      // Create a map of current sequences for quick lookup
      const currentSequenceMap = new Map<number, number>();
      allCategoriesInScope.forEach(cat => {
        currentSequenceMap.set(cat.id, cat.sequence);
      });

      // Process each update: shift conflicting items appropriately
      for (const update of sortedUpdates) {
        const category = categoryMap.get(update.id);
        if (!category) continue;

        const oldSequence = currentSequenceMap.get(update.id) || category.sequence;
        const newSequence = update.sequence;

        if (newSequence < oldSequence) {
          // Moving backward: shift items from new position to old position forward (+1)
          const categoriesToShift = allCategoriesInScope.filter(cat => {
            const catSequence = currentSequenceMap.get(cat.id) || cat.sequence;
            return cat.id !== update.id && 
                   catSequence >= newSequence && 
                   catSequence < oldSequence;
          });

          for (const catToShift of categoriesToShift) {
            const newShiftSequence = (currentSequenceMap.get(catToShift.id) || catToShift.sequence) + 1;
            catToShift.sequence = newShiftSequence;
            currentSequenceMap.set(catToShift.id, newShiftSequence);
            await this.productCategoryRepository.save(catToShift);
            if (!updatedCategories.find(c => c.id === catToShift.id)) {
              updatedCategories.push(catToShift);
            }
          }
        } else if (newSequence > oldSequence) {
          // Moving forward: shift items from old position to new position backward (-1)
          const categoriesToShift = allCategoriesInScope.filter(cat => {
            const catSequence = currentSequenceMap.get(cat.id) || cat.sequence;
            return cat.id !== update.id && 
                   catSequence > oldSequence && 
                   catSequence <= newSequence;
          });

          for (const catToShift of categoriesToShift) {
            const newShiftSequence = (currentSequenceMap.get(catToShift.id) || catToShift.sequence) - 1;
            catToShift.sequence = newShiftSequence;
            currentSequenceMap.set(catToShift.id, newShiftSequence);
            await this.productCategoryRepository.save(catToShift);
            if (!updatedCategories.find(c => c.id === catToShift.id)) {
              updatedCategories.push(catToShift);
            }
          }
        }

        // Update the target category to its new position
        category.sequence = newSequence;
        currentSequenceMap.set(category.id, newSequence);
        await this.productCategoryRepository.save(category);
        if (!updatedCategories.find(c => c.id === category.id)) {
          updatedCategories.push(category);
        }
      }
    }

    return new ResponseDto(
      true,
      'Product category sequences updated successfully',
      200,
      updatedCategories,
    );
  }

  async normalizeSequence(storeId: number): Promise<ResponseDto<any>> {
    // Validate store exists
    const store = await this.storeRepository.findOne({
      where: { id: storeId },
    });

    if (!store) {
      throw new NotFoundException(
        new ResponseDto(false, `Store with ID ${storeId} not found`, 404),
      );
    }

    // Get all categories for this store, scoped by store
    // Use query builder to properly order by parentCategoryId
    const allCategories = await this.productCategoryRepository
      .createQueryBuilder('productCategory')
      .leftJoinAndSelect('productCategory.parentCategory', 'parentCategory')
      .leftJoin('productCategory.store', 'store')
      .where('store.id = :storeId', { storeId })
      .orderBy('productCategory.parentCategoryId', 'ASC', 'NULLS FIRST')
      .addOrderBy('productCategory.sequence', 'ASC')
      .addOrderBy('productCategory.id', 'ASC')
      .getMany();

    if (allCategories.length === 0) {
      return new ResponseDto(
        true,
        'No categories found for this store',
        200,
        [],
      );
    }

    // Group categories by parent (main categories and sub-categories under each parent)
    // Sequence is normalized within each parent scope for the store
    const categoriesByParent = new Map<number | null, ProductCategory[]>();
    
    for (const category of allCategories) {
      const parentId = category.parentCategory?.id || null;
      if (!categoriesByParent.has(parentId)) {
        categoriesByParent.set(parentId, []);
      }
      categoriesByParent.get(parentId)!.push(category);
    }

    // Normalize sequences for each group within the store
    const updatedCategories: ProductCategory[] = [];
    const allNormalizedCategories: ProductCategory[] = [];

    for (const [parentId, categories] of categoriesByParent.entries()) {
      // Sort by current sequence, then by id as tiebreaker
      categories.sort((a, b) => {
        if (a.sequence !== b.sequence) {
          return a.sequence - b.sequence;
        }
        return a.id - b.id;
      });

      // Reassign sequences sequentially starting from 1
      // Sequence is scoped by store and parent combination
      for (let i = 0; i < categories.length; i++) {
        const category = categories[i];
        const newSequence = i + 1;
        
        // Track if this category needs updating
        const needsUpdate = category.sequence !== newSequence;
        
        if (needsUpdate) {
          category.sequence = newSequence;
          await this.productCategoryRepository.save(category);
          updatedCategories.push(category);
        }
        
        // Always add to normalized list (for response)
        allNormalizedCategories.push(category);
      }
    }

    return new ResponseDto(
      true,
      `Sequences normalized successfully for store ${storeId}. Updated ${updatedCategories.length} categories.`,
      200,
      {
        storeId,
        updatedCount: updatedCategories.length,
        totalCount: allNormalizedCategories.length,
        categories: allNormalizedCategories,
      },
    );
  }
}
