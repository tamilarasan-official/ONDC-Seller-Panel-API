import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import {
  CreateProductAddonDto,
  CreateProductDto,
} from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { InjectRepository } from '@nestjs/typeorm';
import { Product } from './entities/product.entity';
import { DeepPartial, Repository } from 'typeorm';
import { ProductImage } from './entities/product-image.entity';
import { ProductTag } from './entities/product-tag.entity';
import { ProductVariant } from './entities/product-variants.entity';
import { ProductInventory } from './entities/product-inventory.entity';
import { ResponseDto } from 'src/shared/response.dto';
import { Store } from 'src/stores/entities/store.entity';
import { ProductCategory } from 'src/product-categories/entities/product-category.entity';
import { Variant } from 'src/attributes/entities/variant.entity';
import path from 'path';
import { randomUUID } from 'crypto';
import { ProductManufacturer } from './entities/product-manufacturer.entity';
import { UploadService } from 'src/shared/upload.service';
import { DtoFactory } from 'src/shared/mappers/factory.util';
import { CustomizationCategory } from 'src/customization-categories/entities/customization-category.entity';
import { ProductVariantCombination } from './entities/product-variant-combination.entity';
import { CreateVariantDto } from './dto/product-variant.dto';
import * as XLSX from 'xlsx';
import {
  BulkProductUploadDto,
  BulkProductError,
  EXCEL_COLUMN_MAPPINGS,
} from './dto/bulk-product.dto';
import { FieldAttributeService } from '../field-attribute/field-attribute.service';
import { Category } from 'src/category/entities/category.entity';
import { ProductAddon } from './entities/product-addon.entity';
import { query } from 'express';

interface ProductRow {
  [key: string]: string | number;
}

interface FieldAttributeType {
  id: number;
  field_name: string;
  field_key: string;
  type: number;
  options?: Record<string, any>;
  is_mandatory: boolean;
  status: boolean;
}

@Injectable()
export class ProductsService {
  constructor(
    @InjectRepository(Product)
    private readonly productRepository: Repository<Product>,

    @InjectRepository(ProductImage)
    private productImageRepository: Repository<ProductImage>,

    @InjectRepository(ProductTag)
    private productTagRepository: Repository<ProductTag>,

    @InjectRepository(ProductVariant)
    private productVariantRepository: Repository<ProductVariant>,

    @InjectRepository(ProductInventory)
    private productInventoryRepository: Repository<ProductInventory>,

    @InjectRepository(Store)
    private readonly storeRepository: Repository<Store>,

    @InjectRepository(ProductCategory)
    private readonly productCategoryRepository: Repository<ProductCategory>,

    @InjectRepository(Variant)
    private readonly variantRepository: Repository<Variant>,

    @InjectRepository(ProductManufacturer)
    private readonly productManufacturerRepository: Repository<ProductManufacturer>,

    @InjectRepository(CustomizationCategory)
    private readonly customizationCategoryRepository: Repository<CustomizationCategory>,

    @InjectRepository(ProductVariantCombination)
    private readonly productVariantCombinationRepository: Repository<ProductVariantCombination>,

    @InjectRepository(Category)
    private readonly categoryRepository: Repository<Category>,

    @InjectRepository(ProductAddon)
    private readonly productAddonRepository: Repository<ProductAddon>,

    private readonly uploadService: UploadService,
    private readonly fieldAttributeService: FieldAttributeService,
  ) { }

  async create(
    createProductDto: CreateProductDto,
    files: Express.Multer.File[],
  ) {
    const store = await this.storeRepository.findOne({
      where: { id: createProductDto.store_id },
    });
    if (!store) {
      throw new NotFoundException(
        new ResponseDto(
          false,
          `Store ID ${createProductDto.store_id} does not exist`,
          400,
        ),
      );
    }

    const category = await this.productCategoryRepository.findOne({
      where: { id: createProductDto.category_id },
    });
    if (!category) {
      throw new NotFoundException(
        new ResponseDto(
          false,
          `Category ID ${createProductDto.category_id} does not exist`,
          400,
        ),
      );
    }

    const { images, tags, inventory, variants, thumbnail_image, ...restDto } =
      createProductDto;

    const product = this.productRepository.create({
      store,
      category,
      ...restDto,
    });

    await this.productRepository.save(product);

    const productDir = `stores/${createProductDto.store_id}/products/${product.id}`;

    const thumbnailImageFile = files.find(
      (f) => f.fieldname === 'thumbnail_image',
    );

    if (thumbnailImageFile) {
      product.thumbnail_image = await this.uploadFile(
        thumbnailImageFile,
        productDir,
        'thumbnail_image',
      );
    }

    product.fid = `${product.id}`;

    await this.productRepository.save(product);

    if (createProductDto.brand) {
      const newManufacturer = this.productManufacturerRepository.create({
        name: createProductDto.brand,
        product: product,
      });
      await this.productManufacturerRepository.save(newManufacturer);
    }

    const imageFiles = files.filter((f) => f.fieldname.startsWith('images'));
    if (imageFiles.length) {
      const productImages = await Promise.all(
        imageFiles.map(async (file) => {
          return this.productImageRepository.create({
            image: await this.uploadFile(file, productDir, 'images'),
            product,
          });
        }),
      );
      await this.productImageRepository.save(productImages);
    }

    if (createProductDto.tags?.length) {
      const productTags = createProductDto.tags.map((tag) =>
        this.productTagRepository.create({ name: tag, product }),
      );
      await this.productTagRepository.save(productTags);
    }

    if (createProductDto.stock_quantity) {
      const productInventory = this.productInventoryRepository.create({
        quantity: createProductDto.stock_quantity,
        product,
      });
      await this.productInventoryRepository.save(productInventory);
    }

    if (restDto.have_variant) {
      if (variants && variants.length === 0) {
        throw new BadRequestException(
          'Variants are required when have_variant is enabled',
        );
      }

      if (variants && variants.length > 0) {
        await Promise.all(
          variants.map(async (variantData) => {
            let variant: ProductVariant;

            const { combinations, id, image, ...restVariant } = variantData;

            variant = this.productVariantRepository.create({
              ...restVariant,
              product,
            });

            const imageFile = files.find(
              (f) =>
                f.fieldname ===
                `variants[${variants.indexOf(variantData)}][image]`,
            );

            if (imageFile) {
              const productDir = `stores/${product.store.id}/products/${product.id}/variants`;
              variant.image = await this.uploadFile(
                imageFile,
                productDir,
                'variant',
              );
            }

            variant = await this.productVariantRepository.save(variant);

            if (
              variantData.combinations &&
              variantData.combinations.length > 0
            ) {
              const combinations = await Promise.all(
                variantData.combinations.map(async (combo) => {
                  const combination =
                    this.productVariantCombinationRepository.create({
                      productVariant: variant,
                      attribute: { id: combo.attribute_id },
                      variant: { id: combo.variant_id },
                    });
                  return await this.productVariantCombinationRepository.save(
                    combination,
                  );
                }),
              );

              variant.combinations = combinations;
              await this.productVariantRepository.save(variant);
            }

            return variant;
          }),
        );
      }
    }

    const savedProduct = await this.findOne(product.id);
    return new ResponseDto(
      true,
      'Product created successfully',
      201,
      savedProduct,
    );
  }

  async findAll(
    page: number = 1,
    limit: number = 10,
    storeId?: number,
    type?: string,
    group?: string,
  ) {
    const queryBuilder = this.productRepository
      .createQueryBuilder('product')
      .leftJoinAndSelect('product.category', 'category')
      .leftJoinAndSelect('product.variants', 'variants');

    if (storeId) {
      queryBuilder.where('product.storeId = :storeId', { storeId });
    }

    if (type && type == 'addon') {
      queryBuilder.andWhere('product.is_addon_item = :isAddon', {
        isAddon: true,
      });
    }

    queryBuilder.orderBy('product.id', 'DESC');

    let results: Product[] = [];
    let total = 0;

    total = await queryBuilder.getCount();

    if (!group || (group !== 'all' && !type) || type !== 'addon') {
      queryBuilder.skip((page - 1) * limit).take(limit);
    }

    results = await queryBuilder.getMany();

    if (!results.length) {
      return new ResponseDto(true, 'No products found', 200, []);
    }

    const productList = DtoFactory.productListDtoArray(results);
    return new ResponseDto(true, 'products retrieved successfully', 200, {
      products: productList,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    });
  }

  async findOne(id: number) {
    const product = await this.productRepository
      .createQueryBuilder('product')
      .leftJoinAndSelect('product.store', 'store')
      .leftJoinAndSelect('store.config', 'config')
      .leftJoinAndSelect('store.category', 'category')
      .leftJoinAndSelect('category.productCategories', 'productCategories')
      .leftJoinAndSelect('category.attributes', 'categoryAttributes')
      .leftJoinAndSelect('categoryAttributes.attribute', 'attributeDetails')
      .leftJoinAndSelect('product.category', 'product_category')
      .leftJoinAndSelect('product.images', 'images')
      .leftJoinAndSelect('product.tags', 'tags')
      .leftJoinAndSelect('product.variants', 'variants')
      .leftJoinAndSelect(
        'product.addons',
        'addons',
        'addons.is_deleted = false',
      )
      .leftJoinAndSelect(
        'addons.customization_category',
        'addon_customization_category',
      )
      .leftJoinAndSelect('addons.addon', 'productAddon')
      .leftJoinAndSelect(
        'product.customization_categories',
        'customization_categories',
      )
      .leftJoinAndSelect('variants.combinations', 'combinations')
      .leftJoinAndSelect('combinations.attribute', 'attribute')
      .leftJoinAndSelect('combinations.variant', 'variant')
      .where('product.id = :id', { id })
      .getOne();

    if (!product) {
      throw new NotFoundException(`Product with ID ${id} not found`);
    }

    return new ResponseDto(
      true,
      'Product retrieved successfully',
      200,
      product,
    );
  }

  async update(
    id: number,
    updateProductDto: UpdateProductDto,
    files: Express.Multer.File[],
  ) {
    const product = await this.productRepository.findOne({
      where: { id },
      relations: [
        'store',
        'category',
        'images',
        'tags',
        'manufacturer',
        'variants'
      ],
    });

    if (!product) {
      throw new NotFoundException(
        new ResponseDto(false, `Product with ID ${id} not found`, 404),
      );
    }

    if (updateProductDto.store_id) {
      const store = await this.storeRepository.findOne({
        where: { id: updateProductDto.store_id },
      });
      if (!store) {
        throw new NotFoundException(
          new ResponseDto(
            false,
            `Store with ID ${updateProductDto.store_id} not found`,
            404,
          ),
        );
      }
      product.store = store;
    }

    if (updateProductDto.category_id) {
      const category = await this.productCategoryRepository.findOne({
        where: { id: updateProductDto.category_id },
      });
      if (!category) {
        throw new NotFoundException(
          new ResponseDto(
            false,
            `Category with ID ${updateProductDto.category_id} not found`,
            404,
          ),
        );
      }
      product.category = category;
    }

    const productDir = `stores/${product.store.id}/products/${product.id}`;

    const thumbnailImageFile = files.find(
      (f) => f.fieldname === 'thumbnail_image',
    );
    if (thumbnailImageFile) {
      product.thumbnail_image = await this.uploadFile(
        thumbnailImageFile,
        productDir,
        'thumbnail_image',
      );
    }

    const {
      category_id,
      store_id,
      thumbnail_image,
      variants,
      ...shallowProductFields
    } = updateProductDto;

    Object.assign(product, shallowProductFields);

    await this.productRepository.save(product);

    if (updateProductDto.stock_quantity) {
      const newInventory = this.productInventoryRepository.create({
        quantity: updateProductDto.stock_quantity,
        product,
      });
      await this.productInventoryRepository.save(newInventory);
    }

    const imageFiles = files.filter((f) => f.fieldname.startsWith('images'));
    if (imageFiles.length) {
      const newImages = await Promise.all(
        imageFiles.map(async (file) =>
          this.productImageRepository.create({
            image: await this.uploadFile(file, productDir, 'images'),
            product,
          }),
        ),
      );
      await this.productImageRepository.save(newImages);
    }

    if (updateProductDto.tags?.length) {
      await this.productTagRepository.delete({ product: { id: product.id } });

      const productTags = updateProductDto.tags.map((tag) =>
        this.productTagRepository.create({ name: tag, product }),
      );
      await this.productTagRepository.save(productTags);
    }

    if (product.have_variant) {
      if (variants && variants.length === 0) {
        throw new BadRequestException(
          'Variants are required when have_variant is enabled',
        );
      }

      if (variants && variants.length > 0) {
        const existingVariantIds =
          product.variants?.map((variant) => variant.id) || [];

        const incomingVariantIds = variants
          .filter((variant) => variant.id !== undefined)
          .map((variant) => +(variant.id as number));

        const variantsToDelete = existingVariantIds.filter(
          (id) => !incomingVariantIds.includes(id),
        );

        if (variantsToDelete.length > 0) {
          await this.productVariantRepository.delete(variantsToDelete);
        }

        await Promise.all(
          variants.map(async (variantData) => {
            let variant: ProductVariant;

            const { combinations, id, image, ...restVariant } = variantData;
            if (variantData.id) {
              const existingVariant =
                await this.productVariantRepository.findOne({
                  where: { id: variantData.id },
                  relations: ['combinations'],
                });

              if (!existingVariant) {
                throw new ResponseDto(
                  false,
                  `Variant with ID ${variantData.id} not found`,
                  404,
                );
              }

              variant = existingVariant;

              Object.assign(variant, restVariant);

              const imageFile = files.find(
                (f) =>
                  f.fieldname ===
                  `variants[${variants.indexOf(variantData)}][image]`,
              );
              if (imageFile) {
                const productDir = `stores/${product.store.id}/products/${product.id}`;
                variant.image = await this.uploadFile(
                  imageFile,
                  productDir,
                  'variant',
                );
              }

              await this.productVariantCombinationRepository.delete({
                productVariant: { id: variant.id },
              });
            } else {
              variant = this.productVariantRepository.create({
                ...restVariant,
                product,
              });

              const imageFile = files.find(
                (f) =>
                  f.fieldname ===
                  `variants[${variants.indexOf(variantData)}][image]`,
              );
              if (imageFile) {
                const productDir = `stores/${product.store.id}/products/${product.id}/variants`;
                variant.image = await this.uploadFile(
                  imageFile,
                  productDir,
                  'variant',
                );
              }
            }

            variant = await this.productVariantRepository.save(variant);

            variant.fid = `v-${product.id}-${variant.id}`;

            if (
              variantData.combinations &&
              variantData.combinations.length > 0
            ) {
              const combinations = await Promise.all(
                variantData.combinations.map(async (combo) => {
                  const combination =
                    this.productVariantCombinationRepository.create({
                      productVariant: variant,
                      attribute: { id: combo.attribute_id },
                      variant: { id: combo.variant_id },
                    });
                  return await this.productVariantCombinationRepository.save(
                    combination,
                  );
                }),
              );

              variant.combinations = combinations;
              await this.productVariantRepository.save(variant);
            }
          }),
        );
      }
    }

    const savedProduct = await this.productRepository
      .createQueryBuilder('product')
      .leftJoinAndSelect('product.store', 'store')
      .leftJoinAndSelect('store.config', 'config')
      .leftJoinAndSelect('store.category', 'category')
      .leftJoinAndSelect('category.productCategories', 'productCategories')
      .leftJoinAndSelect('category.attributes', 'categoryAttributes')
      .leftJoinAndSelect('categoryAttributes.attribute', 'attributeDetails')
      .leftJoinAndSelect('product.category', 'product_category')
      .leftJoinAndSelect('product.images', 'images')
      .leftJoinAndSelect('product.tags', 'tags')
      .leftJoinAndSelect('product.variants', 'variants')
      .leftJoinAndSelect('variants.combinations', 'combinations')
      .leftJoinAndSelect('combinations.attribute', 'attribute')
      .leftJoinAndSelect('combinations.variant', 'variant')
      .where('product.id = :id', { id })
      .getOne();

    return new ResponseDto(
      true,
      'Product updated successfully',
      200,
      savedProduct,
    );
  }

  async remove(id: number) {
    const product = await this.productRepository.findOne({ where: { id } });
    if (!product) {
      throw new ResponseDto(false, `Product with ID ${id} not found`, 404);
    }
    await this.productRepository.remove(product);
    return new ResponseDto(true, 'Product deleted successfully', 200, []);
  }

  async variants(
    id: number,
    variantsDto: CreateVariantDto[],
    files: Express.Multer.File[],
  ) {
    const product = await this.productRepository.findOne({
      where: { id },
      relations: ['variants', 'variants.combinations', 'store'],
    });

    if (!product) {
      throw new ResponseDto(false, 'Product not found', 404);
    }

    // Ensure variantsDto is an array
    const variants = variantsDto || [];

    // Get existing variant IDs for comparison
    const existingVariantIds =
      product.variants?.map((variant) => variant.id) || [];
    const incomingVariantIds = variants
      .filter((variant) => variant.id !== undefined)
      .map((variant) => +(variant.id as number)); // Convert to number for comparison

    // Find variants to delete (existing but not in incoming)
    const variantsToDelete = existingVariantIds.filter(
      (id) => !incomingVariantIds.includes(id),
    );

    // Delete variants not present in request
    if (variantsToDelete.length > 0) {
      await this.productVariantRepository.delete(variantsToDelete);
    }

    // Process each variant in the request
    const processedVariants = await Promise.all(
      variants.map(async (variantDto) => {
        let variant: ProductVariant;

        const { combinations, id, image, ...restDto } = variantDto;

        if (variantDto.id) {
          // Update existing variant
          const existingVariant = await this.productVariantRepository.findOne({
            where: { id: variantDto.id },
            relations: ['combinations'],
          });

          if (!existingVariant) {
            throw new ResponseDto(
              false,
              `Variant with ID ${variantDto.id} not found`,
              404,
            );
          }

          variant = existingVariant;

          // Update variant properties
          Object.assign(variant, restDto);

          // Handle image upload if provided
          if (variantDto.image) {
            const imageFile = files.find(
              (f) =>
                f.fieldname ===
                `variants[${variants.indexOf(variantDto)}][image]`,
            );
            if (imageFile) {
              const productDir = `stores/${product.store.id}/products/${product.id}`;
              variant.image = await this.uploadFile(
                imageFile,
                productDir,
                'variant',
              );
            }
          }

          // Clear existing combinations
          await this.productVariantCombinationRepository.delete({
            productVariant: { id: variant.id },
          });
        } else {
          // Create new variant
          variant = this.productVariantRepository.create({
            ...restDto,
            product,
          });

          // Handle image upload for new variant
          if (variantDto.image) {
            const imageFile = files.find(
              (f) =>
                f.fieldname ===
                `variants[${variants.indexOf(variantDto)}][image]`,
            );
            if (imageFile) {
              const productDir = `stores/${product.store.id}/products/${product.id}/variants`;
              variant.image = await this.uploadFile(
                imageFile,
                productDir,
                'variant',
              );
            }
          }
        }

        // Save the variant first to get its ID
        variant = await this.productVariantRepository.save(variant);

        // Create new combinations
        if (variantDto.combinations && variantDto.combinations.length > 0) {
          const combinations = await Promise.all(
            variantDto.combinations.map(async (combo) => {
              const combination =
                this.productVariantCombinationRepository.create({
                  productVariant: variant,
                  attribute: { id: combo.attribute_id },
                  variant: { id: combo.variant_id },
                });
              return await this.productVariantCombinationRepository.save(
                combination,
              );
            }),
          );

          variant.combinations = combinations;
          await this.productVariantRepository.save(variant);
        }

        return variant;
      }),
    );

    return new ResponseDto(
      true,
      'Product variants updated successfully',
      200,
      processedVariants,
    );
  }

  /**
   * Generic function to handle file uploads.
   * @param file - The uploaded file
   * @param baseDir - Base directory for the product
   * @param subDir - Sub-directory for categorization
   * @returns The saved file path
   */

  private async uploadFile(
    file: Express.Multer.File,
    baseDir: string,
    subDir: string,
  ): Promise<string> {
    const folder = `${baseDir}/${subDir}`;
    const fileExt = path.extname(file.originalname);
    const uniqueId = randomUUID();
    const fileName = `${Date.now()}-${uniqueId}${fileExt}`;
    const s3Key = `${folder}/${fileName}`;

    return this.uploadService.uploadFile(file.buffer, file.mimetype, s3Key);
  }

  async bulkUpload(
    dto: BulkProductUploadDto,
    file: Express.Multer.File,
  ): Promise<ResponseDto<any>> {
    if (!file) {
      throw new BadRequestException('Excel file is required');
    }

    const store = await this.storeRepository.findOne({
      where: { id: dto.store_id },
    });
    if (!store) {
      throw new BadRequestException('Store not found');
    }

    const storeCategory = await this.categoryRepository.findOne({
      where: { id: dto.category_id },
    });

    if (!storeCategory) {
      throw new BadRequestException('Store category not found');
    }

    const workbook = XLSX.read(file.buffer, { type: 'buffer' });
    const worksheet = workbook.Sheets[workbook.SheetNames[0]];
    const rawData = XLSX.utils.sheet_to_json<Record<string, any>>(worksheet);

    const fieldAttributesResponse = await this.fieldAttributeService.findOne(
      dto.category_id,
      'category',
    );

    if (!fieldAttributesResponse.data?.fields) {
      throw new BadRequestException('Custom fields not found for the category');
    }

    const fieldAttributes = fieldAttributesResponse.data
      .fields as FieldAttributeType[];

    const excelDateToJSDate = (excelDate: number): string => {
      const date = new Date(
        (excelDate - 1) * 24 * 60 * 60 * 1000 + Date.UTC(1900, 0, 1),
      );
      const year = date.getUTCFullYear();
      const month = String(date.getUTCMonth() + 1).padStart(2, '0');
      const day = String(date.getUTCDate()).padStart(2, '0');
      return `${year}-${month}-${day}`;
    };

    const products = rawData.map((row) => {
      const transformedRow: { [key: string]: any } = {};

      Object.entries(EXCEL_COLUMN_MAPPINGS).forEach(
        ([excelHeader, dtoField]) => {
          if (row[excelHeader] !== undefined) {
            transformedRow[dtoField] = row[excelHeader];
          }
        },
      );

      fieldAttributes.forEach((field) => {
        if (row[field.field_name] !== undefined) {
          transformedRow[field.field_name] = row[field.field_name];
        }
      });

      return transformedRow;
    });

    const errors: BulkProductError[] = [];
    const validProducts: Array<Partial<Product>> = [];

    for (let i = 0; i < products.length; i++) {
      const product = products[i];
      const rowErrors: { [key: string]: string } = {};
      const customFields: { [key: string]: any } = {};

      const requiredFields = [
        'name',
        'original_price',
        'price',
        'stock_quantity',
        'category',
      ];
      for (const field of requiredFields) {
        if (!product[field] && product[field] !== 0) {
          rowErrors[field] = `${field} is required`;
        }
      }

      let productCategory: ProductCategory | undefined;
      if (product.category) {
        const foundCategory = await this.productCategoryRepository.findOne({
          where: {
            name: String(product.category),
            category: { id: dto.category_id },
          },
        });

        if (!foundCategory) {
          rowErrors['category'] =
            `Product category '${product.category}' not found in store category '${storeCategory.name}'`;
        } else {
          productCategory = foundCategory;
        }
      } else {
        rowErrors['category'] = 'Product category is required';
      }

      const numericFields = [
        'original_price',
        'price',
        'stock_quantity',
        'max_sale_quantity',
        'discount_value',
        'gst_percentage',
        'gst_price',
        'length',
        'breadth',
        'height',
        'weight',
        'return_window',
        'shipment_buffer_window',
        'sequence',
      ];

      for (const field of numericFields) {
        if (product[field] !== undefined && product[field] !== '') {
          const numValue = Number(product[field]);
          if (isNaN(numValue)) {
            rowErrors[field] = `${field} must be a number`;
          }
        }
      }

      const booleanFields = [
        'status',
        'is_cancellable',
        'is_returnable',
        'have_variant',
        'is_addon_item',
      ];
      for (const field of booleanFields) {
        if (product[field] !== undefined && product[field] !== '') {
          const value = String(product[field]).toLowerCase();
          if (!['true', 'false', '0', '1', 'yes', 'no'].includes(value)) {
            rowErrors[field] = `${field} must be a boolean value`;
          }
        }
      }

      for (const field of fieldAttributes) {
        const value = product[field.field_name];

        if (
          field.is_mandatory &&
          (value === undefined || value === null || value === '')
        ) {
          rowErrors[field.field_name] = `${field.field_name} is required`;
          continue;
        }

        if (value !== undefined && value !== null && value !== '') {
          switch (field.type) {
            case 1: // Text
            case 2: // Textarea
              break;

            case 3: // Select
            case 4: // Radio
              const strValue = String(value).trim();
              if (field.options && Object.keys(field.options).length > 0) {
                const validOptions = Object.values(
                  field.options as Record<string, any>,
                );

                const normalizedValue = strValue.toLowerCase();

                let normalizedOptions: string[] = [];
                let originalOptionsMap: Record<string, string> = {};

                validOptions.forEach((opt) => {
                  const splitOpts = String(opt)
                    .split(',')
                    .map((item) => item.trim());
                  splitOpts.forEach((item) => {
                    const lowerItem = item.toLowerCase();
                    normalizedOptions.push(lowerItem);
                    originalOptionsMap[lowerItem] = item;
                  });
                });

                if (!normalizedOptions.includes(normalizedValue)) {
                  rowErrors[field.field_name] =
                    `${field.field_name} must be one of: ${validOptions.join(', ')}`;
                } else {
                  const correctCaseValue = originalOptionsMap[normalizedValue];
                  customFields[field.field_key] = correctCaseValue;
                }
              }
              break;

            case 5: // Checkbox
              if (Array.isArray(value)) {
                if (field.options && Object.keys(field.options).length > 0) {
                  const validOptions = Object.values(
                    field.options as Record<string, any>,
                  );
                  const invalidValues = value.filter(
                    (v) => !validOptions.includes(v),
                  );
                  if (invalidValues.length > 0) {
                    rowErrors[field.field_name] =
                      `Invalid values for ${field.field_name}: ${invalidValues.join(', ')}. Must be from: ${validOptions.join(', ')}`;
                  }
                }
              } else {
                const boolValue = String(value).toLowerCase();
                if (
                  !['true', 'false', '0', '1', 'yes', 'no'].includes(boolValue)
                ) {
                  rowErrors[field.field_name] =
                    `${field.field_name} must be a boolean value`;
                }
              }
              break;

            case 6: // File
              const fileValue = String(value);
              if (!fileValue.match(/^(http|https|\/|\.\/|\.\.\/)/)) {
                rowErrors[field.field_name] =
                  `${field.field_name} must be a valid file path or URL`;
              }
              break;

            case 7: // Date
              const numValue = Number(value);
              if (!isNaN(numValue)) {
                try {
                  const date = new Date(
                    (numValue - 1) * 24 * 60 * 60 * 1000 + Date.UTC(1900, 0, 1),
                  );

                  const formattedDate = date.toISOString().slice(0, 10);

                  customFields[field.field_key] = formattedDate;
                } catch (error) {
                  rowErrors[field.field_name] =
                    `${field.field_name} must be a valid date`;
                }
              } else if (typeof value === 'string') {
                try {
                  const date = new Date(value);
                  if (!isNaN(date.getTime())) {
                    customFields[field.field_key] = date
                      .toISOString()
                      .slice(0, 10);
                  } else {
                    rowErrors[field.field_name] =
                      `${field.field_name} must be a valid date`;
                  }
                } catch {
                  rowErrors[field.field_name] =
                    `${field.field_name} must be a valid date`;
                }
              } else {
                rowErrors[field.field_name] =
                  `${field.field_name} must be a valid date`;
              }
              break;
          }

          customFields[field.field_key] = value;
        }
      }

      if (Object.keys(rowErrors).length > 0) {
        errors.push({
          row: i + 2,
          errors: rowErrors,
          rowData: product,
        });
      } else {
        const convertToBoolean = (value: any) => {
          if (typeof value === 'boolean') return value;
          if (typeof value === 'string') {
            const lowered = value.toLowerCase();
            return ['true', '1', 'yes'].includes(lowered);
          }
          return false;
        };

        let gst_price = 0;
        if (product.gst_percentage != 0) {
          gst_price = (product.price * product.gst_percentage) / 100;
        }

        const newProduct: Partial<Product> = {
          store,
          category: productCategory,
          name: String(product.name),
          short_description: String(product.short_description),
          long_description: String(product.long_description || null),
          barcode: String(product.barcode),
          brand: String(product.brand || ''),
          sequence: typeof product.sequence === 'number' ? product.sequence : 0,
          status: convertToBoolean(product.status ?? true),

          original_price:
            typeof product.original_price === 'number'
              ? product.original_price
              : 0,
          price: typeof product.price === 'number' ? product.price : 0,
          discount_type: String(product.discount_type || 'flat'),
          discount_value:
            typeof product.discount_value === 'number'
              ? product.discount_value
              : 0,
          gst_percentage:
            typeof product.gst_percentage === 'number'
              ? product.gst_percentage
              : 0,

          gst_price: gst_price,

          stock_quantity:
            typeof product.stock_quantity === 'number'
              ? product.stock_quantity
              : 0,
          max_sale_quantity:
            typeof product.max_sale_quantity === 'number'
              ? product.max_sale_quantity
              : 0,

          length: typeof product.length === 'number' ? product.length : 0,
          breadth: typeof product.breadth === 'number' ? product.breadth : 0,
          height: typeof product.height === 'number' ? product.height : 0,
          dimension_uom: String(product.dimension_uom || 'cm'),
          weight: typeof product.weight === 'number' ? product.weight : 0,
          weight_uom: String(product.weight_uom || 'kg'),

          is_cancellable: convertToBoolean(product.is_cancellable),
          is_returnable: convertToBoolean(product.is_returnable),
          return_window:
            typeof product.return_window === 'number'
              ? product.return_window
              : 0,
          shipment_buffer_window:
            typeof product.shipment_buffer_window === 'number'
              ? product.shipment_buffer_window
              : 0,

          uom: String(product.uom || 'unit'),
          uom_value: Number(product.uom_value || 0),

          have_variant: convertToBoolean(product.have_variant),
          is_addon_item: convertToBoolean(product.is_addon_item),

          custom_fields: customFields,
        };

        validProducts.push(newProduct);
      }
    }

    const savedProducts = await this.productRepository.save(validProducts);

    if (errors.length > 0) {
      const errorRows = errors.map((error) => {
        const errorDetails = {
          Row: error.row,
          'Error Details': Object.entries(error.errors)
            .map(([field, msg]) => `${field}: ${msg}`)
            .join('\n'),
          ...error.rowData,
          'Product Category': error.rowData.category || 'Not specified',
        };

        const validationStatus = {};
        Object.keys(error.rowData).forEach((field) => {
          validationStatus[`${field}_validation`] = error.errors[field]
            ? 'Failed'
            : 'Passed';
        });

        return {
          ...errorDetails,
          ...validationStatus,
        };
      });

      const errorWs = XLSX.utils.json_to_sheet(errorRows);

      const colWidths = Object.keys(errorRows[0] || {}).reduce((acc, key) => {
        acc[key] = Math.max(20, key.length * 1.2);
        return acc;
      }, {});

      errorWs['!cols'] = Object.keys(colWidths).map((key) => ({
        wch: colWidths[key],
      }));

      const errorWb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(errorWb, errorWs, 'Validation Errors');

      const errorBuffer = XLSX.write(errorWb, {
        type: 'buffer',
        bookType: 'xlsx',
      });

      return new ResponseDto(
        false,
        'Some products were uploaded successfully, but validation errors were found in others',
        400,
        {
          errorReport: errorBuffer,
          totalProducts: products.length,
          validProducts: savedProducts.length,
          errorCount: errors.length,
          errorSummary: errors.map((e) => ({
            row: e.row,
            errors: e.errors,
            product_category: e.rowData.category || 'Not specified',
          })),
        },
      );
    }

    return new ResponseDto(true, 'All products uploaded successfully', 200, {
      totalProducts: products.length,
      uploadedProducts: savedProducts.length,
    });
  }

  async addons(
    productId: number,
    createProductAddonDto: CreateProductAddonDto,
  ) {
    const { customization_category_id, addons } = createProductAddonDto;

    const product = await this.productRepository.findOne({
      where: { id: productId },
    });

    if (!product) {
      throw new NotFoundException(
        new ResponseDto(false, `Product with ID ${productId} not found`, 404),
      );
    }

    const customizationCategory =
      await this.customizationCategoryRepository.findOne({
        where: { id: customization_category_id },
      });

    if (!customizationCategory) {
      throw new NotFoundException(
        new ResponseDto(false, `Category not found`, 404),
      );
    }

    if (addons && addons.length === 0) {
      throw new BadRequestException(
        new ResponseDto(false, 'At least one addon is required', 400),
      );
    }

    await Promise.all(
      addons.map(async (addon) => {
        const { id, product_id, is_default, ...restAddonDto } = addon;

        const addonProduct = await this.productRepository.findOne({
          where: { id: product_id },
        });

        if (!addonProduct) {
          throw new NotFoundException(
            new ResponseDto(
              false,
              `Addon product with ID ${product_id} not found`,
              404,
            ),
          );
        }

        if (addon.id) {
          const existingAddon = await this.productAddonRepository.findOne({
            where: { id: addon.id },
          });

          if (!existingAddon) {
            throw new NotFoundException(
              new ResponseDto(
                false,
                `Addon with ID ${addon.id} not found`,
                404,
              ),
            );
          }

          Object.assign(existingAddon, {
            is_default,
          });

          await this.productAddonRepository.save(existingAddon);
        } else {
          const newAddon = this.productAddonRepository.create({
            product,
            customization_category: customizationCategory,
            addon: addonProduct,
            is_default: addon.is_default || false,
          });
          const savedAddon = await this.productAddonRepository.save(newAddon);

          savedAddon.fid = `a-${product.id}-${savedAddon.id}`;
          await this.productAddonRepository.save(savedAddon);
        }

        const { original_price, price, discount_type, discount_value } =
          restAddonDto;

        if (
          original_price !== undefined &&
          price !== undefined &&
          discount_type !== undefined &&
          discount_value !== undefined
        ) {
          Object.assign(addonProduct, restAddonDto);
          await this.productRepository.save(addonProduct);
        }
      }),
    );

    return new ResponseDto(true, 'Product addons created successfully', 201);
  }

  async deleteAddon(id: number, addonId: number) {
    const productAddon = await this.productAddonRepository.findOne({
      where: {
        id: addonId,
        product: { id: id },
      },
    });

    if (!productAddon) {
      throw new NotFoundException(
        new ResponseDto(false, `Addon with ID ${addonId} not found`, 404),
      );
    }

    productAddon.is_deleted = true;
    await this.productAddonRepository.save(productAddon);

    return new ResponseDto(true, 'Product addon deleted successfully', 200);
  }

  async deleteImage(id: number) {
    const productImage = await this.productImageRepository.findOne({
      where: { id: id },
    });

    if (!productImage) {
      throw new ResponseDto(
        false,
        `Product Image with ID ${id} not found`,
        404,
      );
    }

    await this.productImageRepository.remove(productImage);

    return new ResponseDto(true, 'Product image deleted successfully', 200);
  }

  // async productUpload(storeId: number, data: any[]): Promise<any> {    
  //   const store = await this.productRepository.manager
  //     .getRepository(Store)
  //     .findOneBy({ id: storeId });

  //   if (!store) {
  //     throw new Error('Store not found');
  //   }

  //   const categoryNames = [...new Set(data.map((d) => d.category?.name))];

  //   const categories = await this.productRepository.manager
  //     .getRepository(ProductCategory)
  //     .createQueryBuilder('category')
  //     .where('category.name IN (:...names)', { names: categoryNames })
  //     .getMany();

  //   const categoryMap = new Map(categories.map((c) => [c.name, c]));

  //   const products = data.map((item, i) => ({
  //     fid: item.productId,
  //     name: item.name,
  //     short_description: item.description?.slice(0, 150) || '',
  //     long_description: item.description || '',
  //     original_price: item.prices?.originalPrice ?? 0,
  //     price: item.prices?.price ?? 0,
  //     discount_value: item.prices?.discount ?? 0,
  //     gst_percentage: item.prices?.gst_percent ?? 0,
  //     gst_price: 0,
  //     uom: item.uom ?? 'unit',
  //     uom_value: item.uom_value ?? 1,
  //     thumbnail_image: item.image?.[0] ?? '',
  //     sequence: i + 1,
  //     store,
  //     category: categoryMap.get(item.category?.name),
  //     status: true,
  //     is_cancellable: false,
  //     is_returnable: false,
  //     return_window: 0,
  //     shipment_buffer_window: 0,
  //     discount_type: 'flat',
  //     length: 0,
  //     breadth: 0,
  //     height: 0,
  //     dimension_uom: 'cm',
  //     weight: 0,
  //     weight_uom: 'kg',
  //     max_sale_quantity: 0,
  //     stock_quantity: 0,
  //     brand: item.manufacturer?.manufacturer_name ?? '',
  //     have_variant: false,
  //     is_addon_item: false,
  //     custom_fields: {
  //       manufacturer_address: item.manufacturer?.manufacturer_address ?? '',
  //       manufacturer_contact: item.manufacturer?.manufacturer_contact ?? '',
  //       nutritional_info: item.manufacturer?.nutritional_info ?? '',
  //       additive_info: item.manufacturer?.additive_info ?? '',
  //       instructions: item.manufacturer?.instructions ?? '',
  //       imported_product_country_of_origin: item.manufacturer?.imported_product_country_of_origin ?? '',
  //       manufacturer_fssai: item.manufacturer?.manufacturer_fssai ?? '',
  //       importer_fssai: item.manufacturer?.importer_fssai ?? '',
  //       common_name_commodity: item.manufacturer?.common_name_commodity ?? '',
  //     },
  //   }));

  //   const productInsert = await this.productRepository.manager
  //     .createQueryBuilder()
  //     .insert()
  //     .into(Product)
  //     .values(products)
  //     .returning(['id'])
  //     .execute();

  //   const productIds = productInsert.generatedMaps.map((p) => p.id);

  //   const productImages = data.flatMap((item, i) =>
  //     (item.image || [])
  //       .filter((url: string) => typeof url === 'string' && url.trim() !== '')
  //       .map((url: string) => ({
  //         image: url,
  //         product: { id: productIds[i] },
  //         status: true,
  //       }))
  //   );

  //   await this.productRepository.manager
  //     .createQueryBuilder()
  //     .insert()
  //     .into(ProductImage)
  //     .values(productImages)
  //     .execute();

  //   return {
  //     products: productIds.length,
  //     images: productImages.length,
  //   };
  // }

  async productUpload(storeId: number, data: any[]): Promise<any> {
    const store = await this.productRepository.manager
      .getRepository(Store)
      .findOneBy({ id: storeId });

    if (!store) {
      throw new Error('Store not found');
    }

    const categoryNames = [...new Set(data.map((d) => d.category?.name))];

    const categories = await this.productRepository.manager
      .getRepository(ProductCategory)
      .createQueryBuilder('category')
      .where('category.name IN (:...names)', { names: categoryNames })
      .getMany();

    const categoryMap = new Map(categories.map((c) => [c.name, c]));

    // Step 1: Insert products without `fid`
    const products = data.map((item, i) => ({
      name: item.name,
      short_description: item.description?.slice(0, 150) || '',
      long_description: item.description || '',
      original_price: item.prices?.originalPrice ?? 0,
      price: item.prices?.price ?? 0,
      discount_value: item.prices?.discount ?? 0,
      gst_percentage: item.prices?.gst_percent ?? 0,
      gst_price: 0,
      uom: item.uom ?? 'unit',
      uom_value: item.uom_value ?? 1,
      thumbnail_image: item.image?.[0] ?? '',
      sequence: i + 1,
      store,
      category: categoryMap.get(item.category?.name),
      status: true,
      is_cancellable: false,
      is_returnable: false,
      return_window: 0,
      shipment_buffer_window: 0,
      discount_type: 'flat',
      length: 0,
      breadth: 0,
      height: 0,
      dimension_uom: 'cm',
      weight: 0,
      weight_uom: 'kg',
      max_sale_quantity: 0,
      stock_quantity: 0,
      brand: item.manufacturer?.manufacturer_name ?? '',
      have_variant: false,
      is_addon_item: false,
      custom_fields: {
        manufacturer_address: item.manufacturer?.manufacturer_address ?? '',
        manufacturer_contact: item.manufacturer?.manufacturer_contact ?? '',
        nutritional_info: item.manufacturer?.nutritional_info ?? '',
        additive_info: item.manufacturer?.additive_info ?? '',
        instructions: item.manufacturer?.instructions ?? '',
        imported_product_country_of_origin: item.manufacturer?.imported_product_country_of_origin ?? '',
        manufacturer_fssai: item.manufacturer?.manufacturer_fssai ?? '',
        importer_fssai: item.manufacturer?.importer_fssai ?? '',
        common_name_commodity: item.manufacturer?.common_name_commodity ?? '',
      },
    }));

    const insertResult = await this.productRepository.manager
      .createQueryBuilder()
      .insert()
      .into(Product)
      .values(products)
      .returning(['id'])
      .execute();

    const productIds = insertResult.generatedMaps.map((p) => p.id);

    // Step 2: Update `fid` for each product using its `id`
    const updatePromises = productIds.map((id) =>
      this.productRepository.update(id, { fid: String(id) })
    );

    await Promise.all(updatePromises);

    // Step 3: Insert product images
    const productImages = data.flatMap((item, i) =>
      (item.image || [])
        .filter((url: string) => typeof url === 'string' && url.trim() !== '')
        .map((url: string) => ({
          image: url,
          product: { id: productIds[i] },
          status: true,
        }))
    );

    await this.productRepository.manager
      .createQueryBuilder()
      .insert()
      .into(ProductImage)
      .values(productImages)
      .execute();

    return {
      products: productIds.length,
      images: productImages.length,
    };
  }

}
