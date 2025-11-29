import {
  Injectable,
  NotFoundException,
  BadRequestException,
  StreamableFile,
} from '@nestjs/common';
import {
  CreateProductAddonDto,
  CreateProductDto,
} from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { InjectRepository } from '@nestjs/typeorm';
import { Product } from './entities/product.entity';
import { Brackets, Repository } from 'typeorm';
import { ProductImage } from './entities/product-image.entity';
import { ProductTag } from './entities/product-tag.entity';
import { ProductVariant } from './entities/product-variants.entity';
import { ProductInventory } from './entities/product-inventory.entity';
import { ResponseDto } from 'src/shared/response.dto';
import { Store } from 'src/stores/entities/store.entity';
import { ProductCategory } from 'src/product-categories/entities/product-category.entity';
import { Variant } from 'src/attributes/entities/variant.entity';
// import path from 'path';
import { randomUUID } from 'crypto';
import { ProductManufacturer } from './entities/product-manufacturer.entity';
import { UploadService } from 'src/shared/upload.service';
import { DtoFactory } from 'src/shared/mappers/factory.util';
import { CustomizationCategory } from 'src/customization-categories/entities/customization-category.entity';
import { ProductVariantCombination } from './entities/product-variant-combination.entity';
import { CreateVariantDto } from './dto/product-variant.dto';
// import XLSX from 'xlsx-js-style';
import {
  BulkProductUploadDto,
  BulkProductError,
  EXCEL_COLUMN_MAPPINGS,
  CatalogRow,
  MenuRow,
} from './dto/bulk-product.dto';
import { FieldAttributeService } from '../field-attribute/field-attribute.service';
import { Category } from 'src/category/entities/category.entity';
import { ProductAddon } from './entities/product-addon.entity';
import { PredefineProductDto } from './dto/predefine-product.dto';
import { FilterDto } from 'src/filters/dto/create-filter.dto';
import { Attribute } from 'src/attributes/entities/attribute.entity';
import { ProductAttribute } from './entities/product-attribute.entity';
import { CategoryAttribute } from 'src/category/entities/category-attribute.entity';
import { ProductCategoryAttribute } from 'src/product-categories/entities/product-category-attribute.entity';
import { CreateMenuDto, MenuListDto, UpdateMenuDto } from './dto/menu.dto';
import { ProductAdditionalInformation } from './entities/product-additional-information.entity';
import { DataSource, In, QueryFailedError } from 'typeorm';
import { instanceToPlain, plainToInstance } from 'class-transformer';
import { StoreConfigProductTimings } from 'src/stores/entities/store-config-product-timing.entity';
import { Readable } from 'stream';
import * as fs from 'fs';
import * as path from 'path';
import * as XLSX from 'xlsx-js-style';
import { Review } from 'src/reviews/entities/review.entity';
import { ExcelErrorHandler } from './utils/excel-error-handler.util';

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

    @InjectRepository(ProductAttribute)
    private readonly productAttributeRepository: Repository<ProductAttribute>,

    @InjectRepository(ProductAdditionalInformation)
    private readonly productAdditionalInformationRepository: Repository<ProductAdditionalInformation>,

    @InjectRepository(StoreConfigProductTimings)
    private readonly storeConfigProductTimingsRepository: Repository<StoreConfigProductTimings>,

    @InjectRepository(Attribute)
    private readonly attributeRepository: Repository<Attribute>,

    @InjectRepository(Review)
    private readonly reviewRepository: Repository<Review>,

    private dataSource: DataSource,
  ) { }

  async create(
    createProductDto: CreateProductDto,
    files: Express.Multer.File[],
    user?: any,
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

    product.created_by = user.id;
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

    product.reference_code = `STR-${store.id}-PRD-${product.id}`;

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

            return variant;
          }),
        );
      }
    }

    if (createProductDto.attributes && createProductDto.attributes.length > 0) {
      const productAttributes = await Promise.all(
        createProductDto.attributes.map(async (attr) => {
          const attribute = await this.attributeRepository.findOne({
            where: { id: attr.attribute_id },
          });

          if (!attribute) {
            throw new NotFoundException(
              new ResponseDto(
                false,
                `Attribute ID ${attr.attribute_id} does not exist`,
                400,
              ),
            );
          }

          const variant = await this.variantRepository.findOne({
            where: { id: attr.variant_id },
          });
          if (!variant) {
            throw new NotFoundException(
              new ResponseDto(
                false,
                `Variant ID ${attr.variant_id} does not exist`,
                400,
              ),
            );
          }

          return this.productAttributeRepository.create({
            attribute: attribute,
            variant: variant,
            product,
          });
        }),
      );

      await this.productAttributeRepository.save(productAttributes);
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
    filters?: FilterDto,
    group?: string,
    storeId?: number,
    type?: string,
  ) {
    const queryBuilder = this.productRepository
      .createQueryBuilder('product')
      .leftJoinAndSelect('product.category', 'category')
      .leftJoinAndSelect('product.variants', 'variants');

    if (storeId) {
      queryBuilder.where('product.storeId = :storeId', {
        storeId: storeId,
      });
    }

    if (type === 'addon') {
      queryBuilder.andWhere('product.is_addon_item = :isAddon', {
        isAddon: true,
      });
    }

    if (filters?.category_id?.length) {
      queryBuilder.andWhere('category.id IN (:...category_id)', {
        category_id: filters.category_id,
      });
    }

    if (filters?.status?.length) {
      queryBuilder.andWhere('product.status IN (:...status)', {
        status: filters.status,
      });
    }

    if (filters?.from_date && filters?.to_date) {
      queryBuilder.andWhere(
        'product.created_at BETWEEN :from_date AND :to_date',
        {
          from_date: filters.from_date,
          to_date: filters.to_date,
        },
      );
    }

    if (filters?.search) {
      const search = `%${filters.search.toLowerCase()}%`;
      queryBuilder.andWhere(
        `(LOWER(product.name) LIKE :search OR 
      LOWER(category.name) LIKE :search OR 
      CAST(product.stock_quantity AS TEXT) LIKE :search OR 
      CAST(product.status AS TEXT) LIKE :search)`,
        { search },
      );
    }

    queryBuilder.orderBy('product.id', 'DESC');

    if (!group || (group !== 'all' && !type) || type !== 'addon') {
      queryBuilder.skip((page - 1) * limit).take(limit);
    }

    const [products, total] = await queryBuilder.getManyAndCount();

    if (!products.length) {
      return new ResponseDto(true, 'No products found', 200, []);
    }

    const productIds = products.map(p => p.id);

    const rawReviews = await this.reviewRepository.query(
      `
      SELECT
        (fq.value ->> 'product_id')::int AS product_id,
        COUNT((fq.value ->> 'rating')::int) AS count,
        AVG((fq.value ->> 'rating')::int) AS avg
      FROM reviews review,
      LATERAL jsonb_array_elements(review.food_quality) AS fq
      WHERE (fq.value ->> 'product_id')::int = ANY($1)
      GROUP BY (fq.value ->> 'product_id')::int;
    `,
      [productIds]
    );

    // Convert to Map
    const reviewMap: any = new Map(
      rawReviews.map(r => [
        Number(r.product_id),
        { count: Number(r.count), avg: Number(r.avg) }
      ])
    );

    const productList = DtoFactory.productListDtoArray(products, reviewMap);

    return new ResponseDto(true, "products retrieved successfully", 200, {
      products: productList,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    });

    // const productList = DtoFactory.productListDtoArray(products);

    // return new ResponseDto(true, 'products retrieved successfully', 200, {
    //   products: productList,
    //   total,
    //   page,
    //   limit,
    //   totalPages: Math.ceil(total / limit),
    // });
  }

  async findOne(id: number) {
    const product = await this.productRepository
      .createQueryBuilder('product')
      .leftJoinAndSelect('product.store', 'store')
      .leftJoinAndSelect('store.config', 'config')
      .leftJoinAndSelect('store.category', 'category')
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
      .leftJoinAndSelect('product.productAttributes', 'productAttributes')
      .leftJoinAndSelect('productAttributes.attribute', 'attributeDetails')
      .leftJoinAndSelect('productAttributes.variant', 'variantDetails')
      .leftJoinAndSelect(
        'product.additional_information',
        'additionalInformation',
      )
      .leftJoinAndSelect(
        'product.productConfigTimings',
        'productConfigTimings',
      )
      .where('product.id = :id', { id })
      .getOne();

    if (!product) {
      throw new NotFoundException(`Product with ID ${id} not found`);
    }

    const rawReviews = await this.reviewRepository.query(
      `
      SELECT
        (fq.value ->> 'product_id')::int AS product_id,
        COUNT((fq.value ->> 'rating')::int) AS count,
        AVG((fq.value ->> 'rating')::float) AS avg
      FROM reviews review,
      LATERAL jsonb_array_elements(review.food_quality) AS fq
      WHERE (fq.value ->> 'product_id')::int = $1
      GROUP BY (fq.value ->> 'product_id')::int;
    `,
      [id]
    );

    const review = rawReviews.length > 0 ? rawReviews[0] : null;

    let review_count = 0;
    let average_rating = null;

    if (review) {
      review_count = Number(review.count);
      average_rating = review.avg;
    }

    const plainProduct = instanceToPlain(product, {
      enableCircularCheck: true,
    });
    plainProduct.review_count = review_count;
    plainProduct.average_rating = average_rating;

    return new ResponseDto(
      true,
      'Product retrieved successfully',
      200,
      plainProduct,
    );
  }

  async update(
    id: number,
    updateProductDto: UpdateProductDto,
    files: Express.Multer.File[],
    user?: any,
  ) {
    const product = await this.productRepository.findOne({
      where: { id },
      relations: [
        'store',
        'category',
        'images',
        'tags',
        'manufacturer',
        'variants',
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

    product.updated_by = user.id;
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

    if (imageFiles.length > 0) {
      if (product.images.length + imageFiles.length > 5) {
        throw new NotFoundException(
          new ResponseDto(false, 'Maximum upload limit reached', 404),
        );
      }
    }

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

    if (updateProductDto.have_variant) {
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
                product: { id: product.id } as any,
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

    if (updateProductDto.have_variant === false) {
      await this.productVariantRepository.delete({
        product: { id: product.id },
      });
    }

    if (updateProductDto.attributes && updateProductDto.attributes.length > 0) {
      await this.productAttributeRepository.delete({
        product: { id: product.id },
      });

      const productAttributes = await Promise.all(
        updateProductDto.attributes.map(async (attr) => {
          const attribute = await this.attributeRepository.findOne({
            where: { id: attr.attribute_id },
          });

          if (!attribute) {
            throw new NotFoundException(
              new ResponseDto(
                false,
                `Attribute ID ${attr.attribute_id} does not exist`,
                400,
              ),
            );
          }

          const variant = await this.variantRepository.findOne({
            where: { id: attr.variant_id },
          });
          if (!variant) {
            throw new NotFoundException(
              new ResponseDto(
                false,
                `Variant ID ${attr.variant_id} does not exist`,
                400,
              ),
            );
          }

          return this.productAttributeRepository.create({
            attribute: attribute,
            variant: variant,
            product,
          });
        }),
      );

      await this.productAttributeRepository.save(productAttributes);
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
      .leftJoinAndSelect('product.productAttributes', 'productAttributes')
      .leftJoinAndSelect('productAttributes.attribute', 'attributeData')
      .leftJoinAndSelect('productAttributes.variant', 'variantData')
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

    const variants = variantsDto || [];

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

    const processedVariants = await Promise.all(
      variants.map(async (variantDto) => {
        let variant: ProductVariant;

        const { combinations, id, image, ...restDto } = variantDto;

        if (variantDto.id) {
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

          Object.assign(variant, restDto);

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

          await this.productVariantCombinationRepository.delete({
            productVariant: { id: variant.id },
          });
        } else {
          variant = this.productVariantRepository.create({
            ...restDto,
            product,
          });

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

        variant = await this.productVariantRepository.save(variant);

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

  async bulkUpload(dto: BulkProductUploadDto, file: Express.Multer.File) {
    if (!file) {
      throw new BadRequestException(
        new ResponseDto(false, 'Excel file is required', 400),
      );
    }

    const store = await this.storeRepository.findOne({
      where: { id: dto.store_id },
    });
    if (!store) {
      throw new NotFoundException(
        new ResponseDto(false, 'Store not found', 400),
      );
    }

    const storeCategory = await this.categoryRepository.findOne({
      where: { id: dto.category_id },
      relations: ['attributes', 'attributes.attribute'],
    });

    if (!storeCategory) {
      throw new NotFoundException(
        new ResponseDto(false, 'Store category not found', 400),
      );
    }

    const workbook = XLSX.read(file.buffer, { type: 'buffer' });
    const worksheet = workbook.Sheets[workbook.SheetNames[0]];
    const rawData = XLSX.utils.sheet_to_json<Record<string, any>>(worksheet, {
      range: 2,
    });

    const categoryCustomFields = await this.fieldAttributeService.findOne(
      dto.category_id,
      'category',
    );

    const categoryFields = categoryCustomFields?.data?.fields || [];

    const excelDateToString = (excelDate: number): string => {
      const date = new Date(Math.round((excelDate - 25569) * 86400 * 1000));
      const dd = String(date.getDate()).padStart(2, '0');
      const mm = String(date.getMonth() + 1).padStart(2, '0');
      const yyyy = date.getFullYear();
      return `${dd}/${mm}/${yyyy}`;
    };

    const products: {
      rawRow: Record<string, any>;
      transformedRow: { [key: string]: any };
    }[] = [];

    for (const row of rawData) {
      const transformedRow: { [key: string]: any } = {};

      Object.entries(EXCEL_COLUMN_MAPPINGS).forEach(
        ([excelHeader, dtoField]) => {
          if (row[excelHeader] !== undefined) {
            transformedRow[dtoField] = row[excelHeader];
          }
        },
      );

      products.push({ rawRow: row, transformedRow });
    }

    const errors: BulkProductError[] = [];
    const validProducts: Array<Partial<Product>> = [];

    for (let i = 0; i < products.length; i++) {
      const { rawRow, transformedRow: product } = products[i];
      const rowErrors: { [key: string]: string } = {};

      const requiredFields = [
        'name',
        'original_price',
        'price',
        'stock_quantity',
        'category',
        'barcode',
        'long_description',
        'gst_percentage',
        'uom',
        'uom_value',
        'max_sale_quantity',
        'is_cancellable',
        'is_returnable',
        'shipment_buffer_window',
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
          relations: ['attributes', 'attributes.attribute'],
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

      let subCategoryFields: FieldAttributeType[] = [];
      if (productCategory) {
        const subCatCustomFields = await this.fieldAttributeService.findOne(
          productCategory.id,
          'sub_category',
        );
        subCategoryFields = subCatCustomFields?.data?.fields || [];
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
        const rawValue = String(product[field])
          .replace(/[^0-9.-]/g, '')
          .trim();
        const numValue = Number(rawValue);
        if (isNaN(numValue)) {
          rowErrors[field] = `${field} must be a valid number`;
        } else {
          product[field] = numValue;
        }
      }

      ['is_cancellable', 'is_returnable'].forEach((field) => {
        const value = product[field];
        if (value !== undefined && value !== '') {
          const normalized = String(value).trim().toLowerCase();
          if (!['yes', 'no'].includes(normalized)) {
            rowErrors[field] = `${field} must be either "Yes" or "No"`;
          }
        }
      });

      const fieldAttributes: FieldAttributeType[] = [
        ...categoryFields,
        ...subCategoryFields,
      ];

      const customFields: { [key: string]: any } = {};
      if (fieldAttributes.length > 0) {
        for (const field of fieldAttributes) {
          const value = rawRow[field.field_name];

          const isPrePackedRaw = rawRow['Is Pre Packed'];
          const isPrePacked =
            typeof isPrePackedRaw === 'string'
              ? ['yes', 'true', '1'].includes(
                isPrePackedRaw.trim().toLowerCase(),
              )
              : Boolean(isPrePackedRaw);

          const conditionallyOptionalFields = [
            'Nutritional Information',
            'Additive Information',
            'Manufacturer FSSAI',
            'Importer FSSAI',
            'Instructions',
          ];

          const categoryName = storeCategory.name?.toLowerCase();

          switch (categoryName) {
            case 'grocery':
              conditionallyOptionalFields.push('Product Type');
              break;
            case 'f&b':
              conditionallyOptionalFields.push('Food Type');
              break;
          }

          const isConditionallyOptional =
            !isPrePacked &&
            conditionallyOptionalFields.includes(field.field_name);

          if (
            field.is_mandatory &&
            !isConditionallyOptional &&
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
                  const validOptions = Object.values(field.options);

                  const normalizedValue = strValue.toLowerCase();

                  const normalizedOptions: string[] = [];
                  const originalOptionsMap: Record<string, string> = {};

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
                    const correctCaseValue =
                      originalOptionsMap[normalizedValue];
                    customFields[field.field_key] = correctCaseValue;
                  }
                }
                break;

              case 5: // Checkbox
                if (Array.isArray(value)) {
                  if (field.options && Object.keys(field.options).length > 0) {
                    const validOptions = Object.values(field.options);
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
                    !['true', 'false', '0', '1', 'yes', 'no'].includes(
                      boolValue,
                    )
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
                    const formattedDate = excelDateToString(numValue);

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

                continue;

              default:
                break;
            }

            customFields[field.field_key] = value;
          }
        }
      }

      if (Object.keys(rowErrors).length > 0) {
        errors.push({
          row: i + 2,
          errors: rowErrors,
          rowData: product,
        });
      } else {
        const convertYesNoToBoolean = (value: any) => {
          if (typeof value === 'string') {
            const trimmed = value.trim().toLowerCase();
            if (trimmed === 'yes') return true;
            if (trimmed === 'no') return false;
          }
        };

        let gst_price = 0;
        if (product.gst_percentage != 0) {
          gst_price = (product.price * product.gst_percentage) / 100;
        }

        const newProduct: Partial<Product> = {
          store,
          category: productCategory,
          name: product.name,
          short_description: product?.short_description ?? null,
          long_description: product?.long_description ?? null,
          barcode: product?.barcode ?? null,
          brand: product?.brand ?? null,
          sequence: typeof product.sequence === 'number' ? product.sequence : 0,
          status: convertYesNoToBoolean(product?.status) ?? true,
          reference_code: product?.reference_code ?? null,

          original_price:
            typeof product.original_price === 'number'
              ? product.original_price
              : 0,
          price: typeof product.price === 'number' ? product.price : 0,
          discount_type: product?.discount_type ?? 'flat',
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
          dimension_uom: product?.dimension_uom ?? 'cm',
          weight: product?.weight ?? null,
          weight_uom: product?.weight_uom ?? null,

          is_cancellable: convertYesNoToBoolean(product.is_cancellable),
          is_returnable: convertYesNoToBoolean(product.is_returnable),
          return_window:
            typeof product.return_window === 'number'
              ? product.return_window
              : 0,
          shipment_buffer_window:
            typeof product.shipment_buffer_window === 'number'
              ? product.shipment_buffer_window
              : 0,

          uom: product?.uom ?? 'unit',
          uom_value: Number(product?.uom_value) ?? 0,

          have_variant: false,
          is_addon_item: false,

          custom_fields: customFields,
        };

        validProducts.push(newProduct);

        // Only lookup existing product if reference_code is provided
        // If reference_code is null, skip lookup to avoid incorrect matches
        if (product.reference_code) {
          const existingProduct = await this.productRepository.findOne({
            where: {
              store: { id: store.id },
              reference_code: product.reference_code,
            },
          });

          if (existingProduct) {
            newProduct.id = existingProduct.id;
          }
        }
      }
    }

    const savedProducts = await this.productRepository.save(validProducts);

    for (let i = 0; i < savedProducts.length; i++) {
      const product = savedProducts[i];
      const rawRow = products[i].rawRow;

      product.fid = `${product.id}`;

      // Auto-generate reference_code if it's null (consistent with regular creation)
      if (!product.reference_code) {
        product.reference_code = `STR-${store.id}-PRD-${product.id}`;
      }

      if (rawRow['Images'] !== '') {
        const imageString = rawRow['Images'];
        const imageUrls =
          typeof imageString === 'string'
            ? imageString
              .split(',')
              .map((url: string) => url.trim())
              .filter(Boolean)
            : [];

        if (imageUrls.length > 0) {
          product.thumbnail_image = imageUrls[0];

          const productImages = await this.createProductImages(
            product,
            imageUrls,
          );

          if (productImages.length > 0) {
            await this.productImageRepository.save(productImages);
          }
        }
      }

      await this.productRepository.save(product);

      const productAttributes = await this.generateProductAttributes(
        product,
        rawRow,
        storeCategory,
      );

      if (productAttributes.length > 0) {
        await this.productAttributeRepository.save(productAttributes);
      }
    }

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

        return {
          ...errorDetails,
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
        'Some products could not be uploaded due to validation errors. Please review and correct the issues to re-upload them.',
        400,
        {
          totalProducts: products.length,
          validProducts: savedProducts.length,
          errorCount: errors.length,
          errorSummary: errors.map((e) => ({
            row: e.row,
            errors: e.errors,
            product_category: e.rowData.category || 'Not specified',
          })),
          errorReport: errorBuffer,
        },
      );
    }

    return new ResponseDto(true, 'All products uploaded successfully', 200, {
      totalProducts: products.length,
      uploadedProducts: savedProducts.length,
    });
  }

  private async generateProductAttributes(
    product: Product,
    rawRow: any,
    storeCategory: Category,
  ): Promise<ProductAttribute[]> {
    const productCategory = await this.productCategoryRepository.findOne({
      where: { id: product.category?.id },
      relations: ['attributes', 'attributes.attribute'],
    });

    const storeAttrs = storeCategory.attributes || [];
    const subcategoryAttrs = productCategory?.attributes || [];

    const mergedAttrMap = new Map<string, { id: number; entity: Attribute }>();
    [...storeAttrs, ...subcategoryAttrs].forEach((attrRel) => {
      const name = attrRel.attribute?.name?.trim();
      if (name && !mergedAttrMap.has(name)) {
        mergedAttrMap.set(name, {
          id: attrRel.attribute.id,
          entity: attrRel.attribute,
        });
      }
    });

    await this.productAttributeRepository.delete({
      product: { id: product.id },
    });

    const productAttributes: ProductAttribute[] = [];

    for (const [attrName, attrData] of mergedAttrMap.entries()) {
      const variantName = String(rawRow[attrName])?.trim();
      if (!variantName) continue;

      const variant = await this.variantRepository.findOne({
        where: {
          name: variantName,
          attribute: { id: attrData.id },
        },
      });

      if (!variant) {
        continue;
      }

      productAttributes.push(
        this.productAttributeRepository.create({
          product,
          attribute: attrData.entity,
          variant,
        }),
      );
    }

    return productAttributes;
  }

  private async createProductImages(product: Product, imageUrls: string[]) {
    const productImages: ProductImage[] = [];

    const otherImages = imageUrls.slice(1);

    for (const url of otherImages) {
      if (typeof url === 'string' && url.trim()) {
        productImages.push(
          this.productImageRepository.create({
            image: url.trim(),
            status: true,
            product,
          }),
        );
      }
    }

    return productImages;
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

  async productUpload(
    storeId: number,
    data: PredefineProductDto[],
  ): Promise<any> {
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

    const products = data.map((item, i) => ({
      name: item.name,
      barcode: item.barcode,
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
      stock_quantity: item.stock_quantity,
      brand: item.manufacturer?.manufacturer_name ?? '',
      have_variant: false,
      is_addon_item: false,
      custom_fields: {
        manufacturer_address: item.manufacturer?.manufacturer_address ?? '',
        manufacturer_contact: item.manufacturer?.manufacturer_contact ?? '',
        nutritional_info: item.manufacturer?.nutritional_info ?? '',
        additive_info: item.manufacturer?.additive_info ?? '',
        instructions: item.manufacturer?.instructions ?? '',
        imported_product_country_of_origin:
          item.manufacturer?.imported_product_country_of_origin ?? '',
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

    const updatePromises = productIds.map((id) =>
      this.productRepository.update(id, { fid: String(id) }),
    );

    await Promise.all(updatePromises);

    const productImages = data.flatMap((item, i) =>
      (item.image || [])
        .filter((url: string) => typeof url === 'string' && url.trim() !== '')
        .map((url: string) => ({
          image: url,
          product: { id: productIds[i] },
          status: true,
        })),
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

  /**
   * F&B - Menu creation
   * @param createMenuDto - DTO containing menu details
   * @param files - Uploaded files (images)
   * @return ResponseDto with the created menu details
   */
  async createMenu(createMenuDto: CreateMenuDto, files: Express.Multer.File[]) {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const {
        store_id,
        sub_category_id,
        variants,
        addon_groups,
        additional_information,
        tags,
        food_type,
        serving_info,
        images,
        ...restMenuDto
      } = createMenuDto;

      // store
      const store = await queryRunner.manager.findOne(Store, {
        where: { id: store_id },
      });
      if (!store) {
        throw new NotFoundException(
          new ResponseDto(false, 'Store not found', 404),
        );
      }

      // sub category
      const subCategory = await queryRunner.manager.findOne(ProductCategory, {
        where: { id: sub_category_id },
      });
      if (!subCategory) {
        throw new NotFoundException(
          new ResponseDto(false, 'Sub category not found', 404),
        );
      }

      // menu static data
      const menuStaticData = {
        ...restMenuDto,
        original_price: restMenuDto.price,
        discount_type: 'flat',
        discount_value: 0,
        max_sale_quantity: 5,
        is_addon_item: true,
        is_cancellable: true,
        is_returnable: false,
        return_window: 0,
        shipment_buffer_window: 2,
        stock_quantity: 0,
        sequence: 1,
        uom: 'unit',
        uom_value: 1,
      };

      // menu creation
      const menu = queryRunner.manager.create(Product, {
        ...menuStaticData,
        store,
        category: subCategory,
      });

      await queryRunner.manager.save(menu);
      menu.fid = `${menu.id}`;
      menu.reference_code = `MNU-${store_id}-${menu.id}`;

      await queryRunner.manager.save(menu);

      const productDir = `stores/${store_id}/products/${menu.id}`;

      // image
      const imageFiles = files.filter((f) => f.fieldname.startsWith('images'));
      if (imageFiles.length) {
        const productImages = await Promise.all(
          imageFiles.map(async (file) => {
            return queryRunner.manager.create(ProductImage, {
              image: await this.uploadFile(file, productDir, 'images'),
              product: menu,
            });
          }),
        );
        await queryRunner.manager.save(productImages);
      }

      const thumbnailImageFile = files.find(
        (f) => f.fieldname === 'thumbnail_image',
      );
      if (thumbnailImageFile) {
        menu.thumbnail_image = await this.uploadFile(thumbnailImageFile, productDir, 'thumbnail_image');
      }
      await queryRunner.manager.save(menu);

      // tags
      if (tags?.length) {
        const menuTags = tags.map((tag) =>
          queryRunner.manager.create(ProductTag, { name: tag, product: menu }),
        );
        await queryRunner.manager.save(menuTags);
      }

      // variants
      if (variants?.length) {
        for (const variantData of variants) {
          const { combinations, ...restVariant } = variantData;

          let variant = queryRunner.manager.create(ProductVariant, {
            ...restVariant,
            uom: 'unit',
            uom_value: 1,
            stock_quantity: menu.stock_quantity,
            original_price: restVariant.price,
            discount_type: 'flat',
            discount_value: 0,
            price: restVariant.price,
            image: menu.images?.[0]?.image || '',
            product: menu,
            gst_percentage: restVariant.gst_percentage ?? 0,
          });

          variant = await queryRunner.manager.save(variant);
          variant.fid = `v-${menu.id}-${variant.id}`;
          await queryRunner.manager.save(variant);

          if (combinations?.length) {
            const comboEntities = combinations.map((combo) =>
              queryRunner.manager.create(ProductVariantCombination, {
                productVariant: variant,
                attribute: { id: combo.attribute_id },
                variant: { id: combo.variant_id },
              }),
            );
            await queryRunner.manager.save(comboEntities);
          }
        }
      }

      // addon groups
      if (addon_groups?.length) {
        for (const addonGroup of addon_groups) {
          const { customization_category_id, addons, ...restAddonGroup } =
            addonGroup;

          let group: CustomizationCategory;

          if (customization_category_id) {
            const customizationCategory = await queryRunner.manager.findOne(
              CustomizationCategory,
              {
                where: { id: customization_category_id },
              },
            );
            if (!customizationCategory) {
              throw new NotFoundException(
                new ResponseDto(false, 'Customization category not found', 404),
              );
            }
            group = customizationCategory;
          } else {
            group = queryRunner.manager.create(CustomizationCategory, {
              ...restAddonGroup,
              product: menu,
            });
            group = await queryRunner.manager.save(group);
          }

          const addonEntities: ProductAddon[] = [];
          for (const addon of addons) {
            const addonProduct = await queryRunner.manager.findOne(Product, {
              where: { id: addon.product_id },
            });
            if (!addonProduct) {
              throw new NotFoundException(
                new ResponseDto(
                  false,
                  `Addon product with ID ${addon.product_id} not found`,
                  404,
                ),
              );
            }

            const newAddon = queryRunner.manager.create(ProductAddon, {
              product: menu,
              customization_category: group,
              addon: addonProduct,
              is_default: addon.is_default || false,
            });

            const savedAddon = await queryRunner.manager.save(newAddon);
            savedAddon.fid = `a-${menu.id}-${savedAddon.id}`;
            addonEntities.push(savedAddon);
          }
          await queryRunner.manager.save(addonEntities);
        }
      }

      // additional information
      if (additional_information) {
        const additionalInfo = queryRunner.manager.create(
          ProductAdditionalInformation,
          {
            ...additional_information,
            food_type,
            serving_info,
            product: menu,
          },
        );
        await queryRunner.manager.save(additionalInfo);

        menu.additional_information = additionalInfo;
        await queryRunner.manager.save(menu);
      }

      if (createMenuDto.product_timing_ids?.length) {
        const timings = await queryRunner.manager.find(
          StoreConfigProductTimings,
          {
            where: { id: In(createMenuDto.product_timing_ids) },
          },
        );

        if (timings.length !== createMenuDto.product_timing_ids.length) {
          throw new BadRequestException(
            new ResponseDto(
              false,
              'One or more product timings are invalid',
              400,
            ),
          );
        }

        menu.productConfigTimings = timings;

        await queryRunner.manager.save(menu);
      }

      // commit transaction
      await queryRunner.commitTransaction();

      const plainMenu = instanceToPlain(menu, { enableCircularCheck: true });

      return new ResponseDto(true, 'Menu created successfully', 201, plainMenu);
    } catch (err) {
      await queryRunner.rollbackTransaction();
      throw err;
    } finally {
      await queryRunner.release();
    }
  }

  async menuList(menuListDto: MenuListDto) {
    const { store_id, category_id, sub_category_id } = menuListDto;

    const query = this.productRepository
      .createQueryBuilder('product')
      .leftJoinAndSelect('product.category', 'category')
      .leftJoinAndSelect('product.store', 'store')
      .leftJoinAndSelect('product.images', 'images')
      .leftJoinAndSelect('product.tags', 'tags')
      .leftJoinAndSelect('product.variants', 'variants')
      .leftJoinAndSelect('variants.combinations', 'variantCombinations')
      .leftJoinAndSelect('variantCombinations.variant', 'variant')
      .leftJoinAndSelect('variantCombinations.attribute', 'attribute')
      .leftJoinAndSelect('product.addons', 'addons')
      .leftJoinAndSelect('addons.customization_category', 'addonCategory')
      .leftJoinAndSelect('addons.addon', 'addonProduct')
      .leftJoinAndSelect('product.additional_information', 'additionalInfo')
      .leftJoinAndSelect('product.productConfigTimings', 'productConfigTimings')
      .andWhere('store.id = :storeId', { storeId: store_id });

    if (category_id) {
      query.leftJoin('category.parentCategory', 'parentCategory').andWhere(
        new Brackets((qb) => {
          qb.where('parentCategory.id = :categoryId', {
            categoryId: category_id,
          }).orWhere('category.id = :categoryId', { categoryId: category_id });
        }),
      );
    }

    if (sub_category_id) {
      query.andWhere('category.id = :categoryId', {
        categoryId: sub_category_id,
      });
    }

    query.orderBy('product.id', 'DESC');

    const items = await query.getMany();

    const plainItems = instanceToPlain(items, { enableCircularCheck: true });

    return new ResponseDto(
      true,
      'Menu list fetched successfully',
      200,
      plainItems,
    );
  }

  async updateMenu(
    id: number,
    updateMenuDto: UpdateMenuDto,
    files: Express.Multer.File[],
  ) {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();

    try {
      await queryRunner.startTransaction();
      const {
        sub_category_id,
        variants,
        addon_groups,
        additional_information,
        tags,
        food_type,
        serving_info,
        images,
        product_timing_ids,
        ...restMenuDto
      } = updateMenuDto;

      const menu = await queryRunner.manager.findOne(Product, {
        where: { id },
        relations: ['store',
          // 'category', 
          'variants', 'additional_information', 'images', 'productConfigTimings'],
      });

      if (!menu) {
        throw new NotFoundException(
          new ResponseDto(false, 'Menu not found', 404),
        );
      }

      if (sub_category_id) {
        const subCategory = await queryRunner.manager.findOne(ProductCategory, {
          where: { id: sub_category_id },
        });
        if (!subCategory) {
          throw new NotFoundException(
            new ResponseDto(false, 'Sub category not found', 404),
          );
        }
        menu.category = subCategory;
      }

      Object.assign(menu, restMenuDto);

      menu.original_price = restMenuDto?.price ?? menu.original_price;

      if (additional_information) {
        if (menu.additional_information) {
          // Object.assign(menu.additional_information, additional_information);
          Object.assign(menu.additional_information, {
            ...additional_information,
            food_type,
            serving_info,
          });

          await queryRunner.manager.save(ProductAdditionalInformation, menu.additional_information);
        } else {
          const additionalInfo = queryRunner.manager.create(
            ProductAdditionalInformation,
            {
              ...additional_information,
              food_type,
              serving_info,
              product: menu,
            },
          );
          await queryRunner.manager.save(additionalInfo);
          menu.additional_information = additionalInfo;
        }
      }

      await queryRunner.manager.update(Product, menu.id, {
        ...restMenuDto,
        original_price: restMenuDto?.price ?? menu.original_price,
        ...(sub_category_id && { category: { id: sub_category_id } }),
        ...(menu.additional_information && { additional_information: menu.additional_information })
      });

      const productDir = `stores/${menu.store.id}/products/${menu.id}`;

      const imageFiles = files.filter((f) => f.fieldname.startsWith('images'));

      if (imageFiles.length > 0) {
        if (menu.images.length + imageFiles.length > 5) {
          throw new NotFoundException(
            new ResponseDto(false, 'Maximum upload limit reached', 404),
          );
        }
      }

      if (imageFiles.length) {
        const productImages = await Promise.all(
          imageFiles.map(async (file) => {
            return queryRunner.manager.create(ProductImage, {
              image: await this.uploadFile(file, productDir, 'images'),
              product: menu,
              status: true,
            });
          }),
        );

        let images = await queryRunner.manager.save(productImages);
        console.log(images);

        menu.images.push(...productImages);
        await queryRunner.manager.save(menu);
      }

      const thumbnailImageFile = files.find(
        (f) => f.fieldname === 'thumbnail_image',
      );
      if (thumbnailImageFile) {
        menu.thumbnail_image = await this.uploadFile(thumbnailImageFile, productDir, 'thumbnail_image');
      }
      await queryRunner.manager.save(menu);

      if (tags) {
        await queryRunner.manager.delete(ProductTag, {
          product: { id: menu.id },
        });
        const menuTags = tags.map((tag) =>
          queryRunner.manager.create(ProductTag, { name: tag, product: menu }),
        );
        await queryRunner.manager.save(menuTags);
      }

      const variantRepository =
        queryRunner.manager.getRepository(ProductVariant);
      const variantCombinationRepository =
        queryRunner.manager.getRepository(ProductVariantCombination);

      if (updateMenuDto.have_variant === true) {
        if (variants && variants.length === 0) {
          throw new BadRequestException(
            'Variants are required when have_variant is enabled',
          );
        }

        if (variants && variants.length > 0) {

          const existingVariantIds =
            menu.variants?.map((variant) => variant.id) || [];

          const incomingVariantIds = variants
            .filter((variant) => variant.id !== undefined)
            .map((variant) => +(variant.id as number));

          const variantsToDelete = existingVariantIds.filter(
            (id) => !incomingVariantIds.includes(id),
          );

          if (variantsToDelete.length > 0) {
            await variantRepository.delete(variantsToDelete);
          }

          await Promise.all(
            variants.map(async (variantData) => {
              let variant: ProductVariant | undefined;

              const { combinations, id, image, ...restVariant } = variantData;
              if (variantData.id) {
                const existingVariant =
                  await variantRepository.findOne({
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
                variant.original_price = restVariant.price;
                variant.price = restVariant.price;
                variant.gst_percentage = restVariant.gst_percentage ?? 0;
                variant.discount_type = 'flat';
                variant.discount_value = 0;
                variant.product = { id: menu.id } as Product;

                const imageFile = files.find(
                  (f) =>
                    f.fieldname ===
                    `variants[${variants.indexOf(variantData)}][image]`,
                );
                if (imageFile) {
                  const productDir = `stores/${menu.store.id}/products/${menu.id}`;
                  variant.image = await this.uploadFile(
                    imageFile,
                    productDir,
                    'variant',
                  );
                }

                await variantCombinationRepository.delete({
                  productVariant: { id: variant.id },
                });
                variant = await variantRepository.save(variant);
              }
              if (!variantData.id) {

                variant = variantRepository.create({
                  ...restVariant,
                  original_price: restVariant.price,
                  discount_type: 'flat',
                  discount_value: 0,
                  price: restVariant.price,
                  gst_percentage: restVariant.gst_percentage ?? 0,
                  product: { id: menu.id } as Product,
                });

                const imageFile = files.find(
                  (f) =>
                    f.fieldname ===
                    `variants[${variants.indexOf(variantData)}][image]`,
                );
                if (imageFile) {
                  const productDir = `stores/${menu.store.id}/products/${menu.id}/variants`;
                  variant.image = await this.uploadFile(
                    imageFile,
                    productDir,
                    'variant',
                  );
                }
                variant = await variantRepository.save(variant);
              }

              if (variant && (!variant.fid || variant.fid !== `v-${menu.id}-${variant.id}`)) {
                variant.fid = `v-${menu.id}-${variant.id}`;
                variant = await variantRepository.save(variant);
              }

              if (
                variant &&
                variantData.combinations &&
                variantData.combinations.length > 0
              ) {
                const combinations = await Promise.all(
                  variantData.combinations.map(async (combo) => {
                    const combination =
                      variantCombinationRepository.create({
                        productVariant: variant!,
                        attribute: { id: combo.attribute_id },
                        variant: { id: combo.variant_id },
                      });
                    return await variantCombinationRepository.save(
                      combination,
                    );
                  }),
                );

                variant.combinations = combinations;
                await variantRepository.save(variant);
              }
            }),
          );
        }
      }

      if (updateMenuDto.have_variant === false) {
        await variantRepository.delete({
          product: { id: menu.id },
        });
      }

      if (addon_groups) {
        for (const addonGroup of addon_groups) {
          const { customization_category_id, addons, ...restAddonGroup } =
            addonGroup;

          const group = queryRunner.manager.create(CustomizationCategory, {
            ...restAddonGroup,
            product: menu,
          });
          await queryRunner.manager.save(group);

          const addonEntities: ProductAddon[] = [];
          for (const addon of addons) {
            const addonProduct = await queryRunner.manager.findOne(Product, {
              where: { id: addon.product_id },
            });
            if (!addonProduct) {
              throw new NotFoundException(
                new ResponseDto(
                  false,
                  `Addon product with ID ${addon.product_id} not found`,
                  404,
                ),
              );
            }

            const newAddon = queryRunner.manager.create(ProductAddon, {
              product: menu,
              customization_category: group,
              addon: addonProduct,
              is_default: addon.is_default || false,
            });

            const savedAddon = await queryRunner.manager.save(newAddon);
            savedAddon.fid = `a-${menu.id}-${savedAddon.id}`;
            addonEntities.push(savedAddon);
          }
          await queryRunner.manager.save(addonEntities);
        }
      }

      // Handle product_timing_ids: if explicitly provided (including empty array), update timings
      // If undefined, don't change existing timings
      if (product_timing_ids !== undefined) {
        if (product_timing_ids.length === 0) {
          // Clear all product timings by setting to empty array
          menu.productConfigTimings = [];
          await queryRunner.manager.save(menu);
        } else {
          // Update with provided timing IDs
          const timings = await queryRunner.manager.find(
            StoreConfigProductTimings,
            {
              where: { id: In(product_timing_ids) },
            },
          );

          if (timings.length !== product_timing_ids.length) {
            throw new BadRequestException(
              new ResponseDto(
                false,
                'One or more product timings are invalid',
                400,
              ),
            );
          }
          timings.map(timing => {
            timing.status = true;
          });

          menu.productConfigTimings = timings;
          await queryRunner.manager.save(menu);
        }
      }

      await queryRunner.commitTransaction();

      // Reload the menu with all relations to ensure we return complete updated data
      // const updatedMenu = await queryRunner.manager.findOne(Product, {
      //   where: { id: menu.id },
      //   relations: [
      //     'store',
      //     'category',
      //     'variants',
      //     'variants.combinations',
      //     'variants.combinations.variant',
      //     'variants.combinations.attribute',
      //     'images',
      //     'tags',
      //     'additional_information',
      //     'customization_categories',
      //     'customization_categories.addons',
      //     'customization_categories.addons.addon',
      //     'customization_categories.config',
      //     'addons',
      //     'addons.addon',
      //     'productAttributes',
      //     'productAttributes.attribute',
      //     'inventories',
      //     'manufacturer',
      //     'productConfigTimings',
      //   ],
      // });

      // const plainMenu = instanceToPlain(updatedMenu, { enableCircularCheck: true });

      return new ResponseDto(true, 'Menu updated successfully', 200);
    } catch (err) {
      if (queryRunner.isTransactionActive) {
        await queryRunner.rollbackTransaction();
      }
      throw err;
    } finally {
      await queryRunner.release();
    }
  }

  // async fAndbBulkUpload(file: Express.Multer.File, storeId: number, orgCode?: string) {
  //   if (!file) throw new BadRequestException('No file uploaded');

  //   const workbook = XLSX.read(file.buffer, { type: 'buffer' });
  //   const menuSheet = workbook.Sheets['Menu'];
  //   const catalogSheet = workbook.Sheets['Catalog'];
  //   if (!catalogSheet)
  //     throw new BadRequestException('Catalog sheet is required');

  //   const menuSheetOptional = menuSheet ?? null;

  //   const normalizeHeaders = (data: any[]) =>
  //     data.map((row) =>
  //       Object.keys(row).reduce((acc, key) => {
  //         const normalizedKey = key.toString().trim().toLowerCase().replace(/\s+/g, '');
  //         acc[normalizedKey] = row[key];
  //         return acc;
  //       }, {} as Record<string, any>)
  //     );

  //   let menuData: any[] = [];

  //   if (menuSheetOptional) {
  //     menuData = normalizeHeaders(
  //       XLSX.utils.sheet_to_json(menuSheetOptional, { range: 2 })
  //     );
  //     if (!menuData.length)
  //       throw new BadRequestException('Menu sheet is empty');
  //   }
  //   const catalogData = normalizeHeaders(XLSX.utils.sheet_to_json(catalogSheet, { range: 2 }));

  //   if (!catalogData.length) throw new BadRequestException('Catalog sheet is empty');

  //   const store = await this.storeRepository.findOne({
  //     where: { id: storeId },
  //     relations: ['category'],
  //   });
  //   if (!store) throw new BadRequestException(`Store with id ${storeId} not found`);
  //   if (store.organization_code !== orgCode)
  //     throw new BadRequestException(`Store does not belong to organization "${orgCode}"`);
  //   if (store.category?.name !== 'F&B')
  //     throw new BadRequestException('Store must belong to category "F&B"');

  //   let categoryPairs: { parent: string; child: string }[] = [];

  //   if (menuData.length) {
  //     categoryPairs = menuData
  //       .map((r) => ({
  //         parent: String(r['productcategory'] ?? '').trim(),
  //         child: String(r['productsubcategory'] ?? '').trim(),
  //       }))
  //       .filter((r) => !!r.parent);
  //   }

  //   // const allCategoryNames = Array.from(
  //   //   new Set(categoryPairs.flatMap((r) => [r.parent, r.child]).filter(Boolean))
  //   // );

  //   // const existingCategories = allCategoryNames.length
  //   //   ? await this.productCategoryRepository.find({
  //   //     where: { store: { id: store.id }, name: In(allCategoryNames) },
  //   //     relations: ['parentCategory'],
  //   //     select: ['id', 'name'],
  //   //   })
  //   //   : [];

  //   // const categoryMap = new Map<string, ProductCategory>();
  //   // for (const c of existingCategories) categoryMap.set(c.name.toLowerCase(), c);

  //   // const newParents: Partial<ProductCategory>[] = [];
  //   // for (const parentName of new Set(categoryPairs.map((r) => r.parent))) {
  //   //   if (parentName && !categoryMap.has(parentName.toLowerCase())) {
  //   //     newParents.push({
  //   //       name: parentName,
  //   //       store,
  //   //       status: true,
  //   //       category: store.category,
  //   //     } as any);
  //   //   }
  //   // }

  //   // if (newParents.length) {
  //   //   await this.productCategoryRepository.insert(newParents);
  //   //   const insertedParents = await this.productCategoryRepository.find({
  //   //     where: { store: { id: store.id }, name: In(newParents.map((p) => p.name as string)) },
  //   //     select: ['id', 'name'],
  //   //   });
  //   //   for (const c of insertedParents) categoryMap.set(c.name.toLowerCase(), c);
  //   // }

  //   // const newChildren: Partial<ProductCategory>[] = [];
  //   // for (const r of categoryPairs) {
  //   //   const child = r.child?.trim();
  //   //   if (!child || categoryMap.has(child.toLowerCase())) continue;
  //   //   const parent = categoryMap.get(r.parent.toLowerCase());
  //   //   if (!parent) continue;
  //   //   newChildren.push({
  //   //     name: child,
  //   //     store,
  //   //     status: true,
  //   //     category: store.category,
  //   //     parentCategory: parent,
  //   //   } as any);
  //   // }

  //   // if (newChildren.length) {
  //   //   await this.productCategoryRepository.insert(newChildren);
  //   //   const insertedChildren = await this.productCategoryRepository.find({
  //   //     where: { store: { id: store.id }, name: In(newChildren.map((c) => c.name as string)) },
  //   //     relations: ['parentCategory'],
  //   //     select: ['id', 'name', 'parentCategory'],
  //   //   });
  //   //   for (const c of insertedChildren) categoryMap.set(c.name.toLowerCase(), c);
  //   // }

  //   const categoryMap = new Map<string, ProductCategory>();

  //   if (categoryPairs.length) {

  //     const allCategoryNames = Array.from(
  //       new Set(categoryPairs.flatMap((r) => [r.parent, r.child]).filter(Boolean))
  //     );

  //     const existingCategories = allCategoryNames.length
  //       ? await this.productCategoryRepository.find({
  //         where: { store: { id: store.id }, name: In(allCategoryNames) },
  //         relations: ['parentCategory'],
  //         select: ['id', 'name'],
  //       })
  //       : [];

  //     for (const c of existingCategories)
  //       categoryMap.set(c.name.toLowerCase(), c);

  //     const newParents: Partial<ProductCategory>[] = [];
  //     for (const parentName of new Set(categoryPairs.map((r) => r.parent))) {
  //       if (parentName && !categoryMap.has(parentName.toLowerCase())) {
  //         newParents.push({
  //           name: parentName,
  //           store,
  //           status: true,
  //           category: store.category,
  //         } as any);
  //       }
  //     }

  //     if (newParents.length) {
  //       await this.productCategoryRepository.insert(newParents);
  //       const insertedParents = await this.productCategoryRepository.find({
  //         where: { store: { id: store.id }, name: In(newParents.map((p) => p.name as string)) },
  //         select: ['id', 'name'],
  //       });
  //       for (const c of insertedParents) categoryMap.set(c.name.toLowerCase(), c);
  //     }

  //     const newChildren: Partial<ProductCategory>[] = [];
  //     for (const r of categoryPairs) {
  //       const child = r.child?.trim();
  //       if (!child || categoryMap.has(child.toLowerCase())) continue;
  //       const parent = categoryMap.get(r.parent.toLowerCase());
  //       if (!parent) continue;
  //       newChildren.push({
  //         name: child,
  //         store,
  //         status: true,
  //         category: store.category,
  //         parentCategory: parent,
  //       } as any);
  //     }

  //     if (newChildren.length) {
  //       await this.productCategoryRepository.insert(newChildren);
  //       const insertedChildren = await this.productCategoryRepository.find({
  //         where: { store: { id: store.id }, name: In(newChildren.map((c) => c.name as string)) },
  //         relations: ['parentCategory'],
  //         select: ['id', 'name', 'parentCategory'],
  //       });
  //       for (const c of insertedChildren) categoryMap.set(c.name.toLowerCase(), c);
  //     }
  //   }

  //   const refCodes = catalogData
  //     .map((r) => String(r['productcode'] ?? '').trim())
  //     .filter(Boolean);

  //   const existingProducts = refCodes.length
  //     ? await this.productRepository.find({
  //       where: { store: { id: store.id }, reference_code: In(refCodes) },
  //       select: ['id', 'reference_code'],
  //     })
  //     : [];

  //   const refToExisting = new Map(existingProducts.map((p) => [p.reference_code, p]));
  //   const nowBase = Date.now();
  //   const upsertPayload: Partial<Product>[] = [];

  //   for (let i = 0; i < catalogData.length; i++) {
  //     const row = catalogData[i];
  //     const refCode = String(row['productcode'] ?? '').trim() || `auto-${nowBase}-${i}`;
  //     const catName = String(row['productsubcategory'] ?? row['productcategory'] ?? '')
  //       .trim()
  //       .toLowerCase();
  //     const category = categoryMap.get(catName);
  //     if (!category) continue;

  //     const price = Number(row['mrp'] ?? 0) || 0;
  //     const gst = Number(row['gst_percentage'] ?? 0) || 0;

  //     const baseProduct: Partial<Product> = {
  //       store: { id: store.id } as Store,
  //       category: { id: category.id } as ProductCategory,
  //       reference_code: refCode, // ← NO LOWERCASE
  //       name: String(row['productname'] ?? '').trim(),
  //       long_description: row['description'] ?? '',
  //       original_price: price,
  //       price,
  //       gst_percentage: gst,
  //       status: String(row['status'] ?? 'active').trim().toLowerCase() === 'active',
  //       sequence: i + 1,
  //       is_cancellable: true,
  //     };

  //     const existing = refToExisting.get(refCode);
  //     if (existing) baseProduct.id = existing.id; // attach for update

  //     upsertPayload.push(baseProduct);
  //   }

  //   const savedProducts = await this.productRepository.save(upsertPayload);

  //   for (const product of savedProducts) {
  //     product.fid = `${product.id}`;
  //     await this.productRepository.save(product);
  //   }

  //   const refToProduct = new Map(savedProducts.map((p) => [p.reference_code, p]));
  //   const allInfos: Partial<ProductAdditionalInformation>[] = [];
  //   const tagRows: Partial<ProductTag>[] = [];

  //   const uniqueFoodTimings = new Set(
  //     catalogData
  //       .map((r) => String(r['foodtimings'] ?? '').split(','))
  //       .flat()
  //       .map((s) => s.trim())
  //       .filter(Boolean)
  //   );

  //   const allExistingTimings = uniqueFoodTimings.size
  //     ? await this.storeConfigProductTimingsRepository.find({
  //       where: { config: { store: { id: store.id } }, name: In([...uniqueFoodTimings]) },
  //       select: ['id', 'name'],
  //     })
  //     : [];

  //   const timingMap = new Map(allExistingTimings.map((t) => [t.name.toLowerCase(), t]));
  //   const productIdToTimings = new Map<number, StoreConfigProductTimings[]>();

  //   for (const row of catalogData) {
  //     const refCode = String(row['productcode'] ?? '').trim();
  //     const product = refToProduct.get(refCode);
  //     if (!product) continue;

  //     const predefinedTags = String(row['predefinedtags'] ?? '')
  //       .split(',')
  //       .map((s) => s.trim())
  //       .filter(Boolean);

  //     const tags = Array.from(
  //       new Set(
  //         String(row['tags'] ?? '')
  //           .split(',')
  //           .map((s) => s.trim())
  //           .filter(Boolean)
  //       )
  //     );

  //     const foodTimings = String(row['foodtimings'] ?? '')
  //       .split(',')
  //       .map((s) => s.trim().toLowerCase())
  //       .filter(Boolean);

  //     const spiceLevels = String(row['spicelevel'] ?? '')
  //       .split(',')
  //       .map((s) => s.trim())
  //       .filter(Boolean);

  //     const frosting = String(row['frosting'] ?? '')
  //       .split(',')
  //       .map((f) => f.trim())
  //       .filter(Boolean);

  //     const nInfo = {
  //       fat_count: { uom: String(row['fatunit'] ?? 'grams'), value: String(row['fatcount'] ?? '') },
  //       fiber_count: { uom: String(row['fiberunit'] ?? 'grams'), value: String(row['fibercount'] ?? '') },
  //       calorie_count: { uom: String(row['calorieunit'] ?? 'grams'), value: String(row['caloriecount'] ?? '') },
  //       protein_count: { uom: String(row['proteinunit'] ?? 'grams'), value: String(row['proteincount'] ?? '') },
  //       weight_per_serving: { uom: String(row['weightunit'] ?? 'grams'), value: String(row['weightperserving'] ?? '') },
  //       carbohydrates_count: { uom: String(row['carbohydratesunit'] ?? 'grams'), value: String(row['carbohydratescount'] ?? '') },
  //     };

  //     const current = await this.productRepository
  //       .createQueryBuilder('p')
  //       .select('p.product_additional_information_id', 'aid')
  //       .where('p.id = :pid', { pid: product.id })
  //       .getRawOne<{ aid: number | null }>();

  //     if (current?.aid) {
  //       await this.productRepository
  //         .createQueryBuilder()
  //         .update(Product)
  //         .set({ additional_information: null } as any)
  //         .where('id = :pid', { pid: product.id })
  //         .execute();

  //       await this.productAdditionalInformationRepository
  //         .createQueryBuilder()
  //         .delete()
  //         .from(ProductAdditionalInformation)
  //         .where('id = :aid', { aid: current.aid })
  //         .execute();
  //     }

  //     await this.productTagRepository
  //       .createQueryBuilder()
  //       .delete()
  //       .from(ProductTag)
  //       .where('"productId" = :pid', { pid: product.id })
  //       .execute();

  //     allInfos.push({
  //       product: { id: product.id } as Product,
  //       food_type: String(row['foodtype'] ?? 'veg').trim().toLowerCase(),
  //       serving_info: String(row['numberofpeople'] ?? 1),
  //       tags: predefinedTags,
  //       spice_levels: spiceLevels,
  //       frosting,
  //       nutritional_info: nInfo,
  //     });

  //     for (const t of tags) {
  //       tagRows.push({ product: { id: product.id } as Product, name: t });
  //     }

  //     const validTimings = foodTimings
  //       .map((ft) => timingMap.get(ft))
  //       .filter((t): t is StoreConfigProductTimings => !!t);

  //     productIdToTimings.set(product.id, validTimings);
  //   }

  //   const qr = this.dataSource.createQueryRunner();
  //   await qr.connect();
  //   await qr.startTransaction();

  //   try {
  //     if (allInfos.length) await qr.manager.save(ProductAdditionalInformation, allInfos);
  //     if (tagRows.length) await qr.manager.save(ProductTag, tagRows);

  //     for (const [pid, timings] of productIdToTimings.entries()) {
  //       const product = await qr.manager.findOne(Product, { where: { id: pid }, relations: ['productConfigTimings'] });
  //       if (product) {
  //         product.productConfigTimings = timings;
  //         await qr.manager.save(Product, product);
  //       }
  //     }

  //     await qr.commitTransaction();
  //     return { message: `F&B Bulk Upload completed successfully. ${savedProducts.length} products processed.` };
  //   } catch (err) {
  //     await qr.rollbackTransaction();
  //     throw new BadRequestException(`Error during import: ${err.message}`);
  //   } finally {
  //     await qr.release();
  //   }
  // }



  // async fAndbBulkUpload(
  //   file: Express.Multer.File,
  //   storeId: number,
  //   orgCode?: string
  // ) {
  //   if (!file) throw new BadRequestException('No file uploaded');

  //   const workbook = XLSX.read(file.buffer, { type: 'buffer' });
  //   const menuSheet = workbook.Sheets['Menu'] ?? null;
  //   const catalogSheet = workbook.Sheets['Catalog'];

  //   if (!catalogSheet)
  //     throw new BadRequestException('Catalog sheet is required');

  //   const normalizeHeaders = (data: any[]) =>
  //     data.map((row) =>
  //       Object.keys(row).reduce((acc, key) => {
  //         const normalizedKey = key
  //           .toString()
  //           .trim()
  //           .toLowerCase()
  //           .replace(/\s+/g, '');
  //         acc[normalizedKey] = row[key];
  //         return acc;
  //       }, {} as Record<string, any>)
  //     );

  //   const catalogData = normalizeHeaders(
  //     XLSX.utils.sheet_to_json(catalogSheet, { range: 2 })
  //   );
  //   if (!catalogData.length)
  //     throw new BadRequestException('Catalog sheet is empty');

  //   const store = await this.storeRepository.findOne({
  //     where: { id: storeId },
  //     relations: ['category'],
  //   });

  //   if (!store) throw new BadRequestException(`Store with id ${storeId} not found`);
  //   if (store.organization_code !== orgCode)
  //     throw new BadRequestException(
  //       `Store does not belong to organization "${orgCode}"`
  //     );
  //   if (store.category?.name !== 'F&B')
  //     throw new BadRequestException('Store must belong to category "F&B"');

  //   const isCreateFlow = !!menuSheet;
  //   const isUpdateFlow = !menuSheet;

  //   if (isCreateFlow) {
  //     const menuData = normalizeHeaders(
  //       XLSX.utils.sheet_to_json(menuSheet, { range: 2 })
  //     );
  //     if (!menuData.length)
  //       throw new BadRequestException('Menu sheet is empty');

  //     const categoryPairs = menuData
  //       .map((r) => ({
  //         parent: String(r['productcategory'] ?? '').trim(),
  //         child: String(r['productsubcategory'] ?? '').trim(),
  //       }))
  //       .filter((r) => !!r.parent);

  //     const allCategoryNames = Array.from(
  //       new Set(
  //         categoryPairs.flatMap((r) => [r.parent, r.child]).filter(Boolean)
  //       )
  //     );

  //     const existingCategories = await this.productCategoryRepository.find({
  //       where: { store: { id: store.id }, name: In(allCategoryNames) },
  //       relations: ['parentCategory'],
  //     });

  //     const categoryMap = new Map<string, ProductCategory>();
  //     for (const c of existingCategories)
  //       categoryMap.set(c.name.toLowerCase(), c);

  //     const newParents: any[] = [];

  //     for (const parentName of new Set(categoryPairs.map((r) => r.parent))) {
  //       if (!categoryMap.has(parentName.toLowerCase())) {
  //         newParents.push(
  //           this.productCategoryRepository.create({
  //             name: parentName,
  //             store,
  //             status: true,
  //             category: store.category,
  //           })
  //         );
  //       }
  //     }

  //     if (newParents.length)
  //       await this.productCategoryRepository.save(newParents);

  //     newParents.forEach((c) => categoryMap.set(c.name!.toLowerCase(), c));

  //     const newChildren: any[] = [];
  //     for (const r of categoryPairs) {
  //       const childName = r.child.trim();
  //       if (!childName || categoryMap.has(childName.toLowerCase())) continue;

  //       const parent = categoryMap.get(r.parent.toLowerCase());
  //       if (!parent) continue;

  //       newChildren.push(
  //         this.productCategoryRepository.create({
  //           name: childName,
  //           store,
  //           status: true,
  //           category: store.category,
  //           parentCategory: parent,
  //         })
  //       );
  //     }
  //     if (newChildren.length)
  //       await this.productCategoryRepository.save(newChildren);

  //     newChildren.forEach((c) => categoryMap.set(c.name.toLowerCase(), c));

  //     return await this.processProductSaveFlow(
  //       catalogData,
  //       categoryMap,
  //       store
  //     );
  //   }

  //   if (isUpdateFlow) {
  //     const categoryNames = Array.from(
  //       new Set(
  //         catalogData
  //           .map((r) =>
  //             String(
  //               r['productsubcategory'] ??
  //               r['productcategory'] ??
  //               ''
  //             ).trim()
  //           )
  //           .filter(Boolean)
  //       )
  //     );

  //     const existingCategories = await this.productCategoryRepository.find({
  //       where: { store: { id: store.id }, name: In(categoryNames) },
  //       select: ['id', 'name'],
  //       relations: ['parentCategory'],
  //     });

  //     const categoryMap = new Map<string, ProductCategory>();
  //     existingCategories
  //       .filter((c) => c.parentCategory !== null)
  //       .forEach((c) =>
  //         categoryMap.set(c.name.toLowerCase(), c)
  //       );

  //     return await this.processProductSaveFlow(
  //       catalogData,
  //       categoryMap,
  //       store
  //     );
  //   }
  // }

  //stage two

  // private delay(ms: number) {
  //   return new Promise((resolve) => setTimeout(resolve, ms));
  // }

  // private arrayChunk<T>(array: T[], size: number): T[][] {
  //   const chunks: T[][] = [];
  //   for (let i = 0; i < array.length; i += size) {
  //     chunks.push(array.slice(i, i + size));
  //   }
  //   return chunks;
  // }

  // async fAndbBulkUpload(
  //   file: Express.Multer.File,
  //   storeId: number,
  //   orgCode?: string
  // ) {
  //   if (!file) throw new BadRequestException('No file uploaded');

  //   const workbook = XLSX.read(file.buffer, { type: 'buffer' });
  //   const menuSheet = workbook.Sheets['Menu'] ?? null;
  //   const catalogSheet = workbook.Sheets['Catalog'];

  //   if (!catalogSheet)
  //     throw new BadRequestException('Catalog sheet is required');

  //   const normalizeHeaders = (data: any[]) =>
  //     data.map((row) =>
  //       Object.keys(row).reduce((acc, key) => {
  //         const normalizedKey = key
  //           .toString()
  //           .trim()
  //           .toLowerCase()
  //           .replace(/\s+/g, '');
  //         acc[normalizedKey] = row[key];
  //         return acc;
  //       }, {} as Record<string, any>)
  //     );

  //   const catalogData = normalizeHeaders(
  //     XLSX.utils.sheet_to_json(catalogSheet, { range: 2 })
  //   );
  //   if (!catalogData.length)
  //     throw new BadRequestException('Catalog sheet is empty');

  //   const store = await this.storeRepository.findOne({
  //     where: { id: storeId },
  //     relations: ['category'],
  //   });

  //   if (!store) throw new BadRequestException(`Store with id ${storeId} not found`);
  //   if (store.organization_code !== orgCode)
  //     throw new BadRequestException(
  //       `Store does not belong to organization "${orgCode}"`
  //     );
  //   if (store.category?.name !== 'F&B')
  //     throw new BadRequestException('Store must belong to category "F&B"');

  //   const isCreateFlow = !!menuSheet;
  //   const isUpdateFlow = !menuSheet;

  //   if (isCreateFlow) {
  //     const menuData = normalizeHeaders(
  //       XLSX.utils.sheet_to_json(menuSheet, { range: 2 })
  //     );
  //     if (!menuData.length)
  //       throw new BadRequestException('Menu sheet is empty');

  //     const categoryPairs = menuData
  //       .map((r) => ({
  //         parent: String(r['productcategory'] ?? '').trim(),
  //         child: String(r['productsubcategory'] ?? '').trim(),
  //       }))
  //       .filter((r) => !!r.parent);

  //     const allCategoryNames = Array.from(
  //       new Set(
  //         categoryPairs.flatMap((r) => [r.parent, r.child]).filter(Boolean)
  //       )
  //     );

  //     const existingCategories = await this.productCategoryRepository.find({
  //       where: { store: { id: store.id }, name: In(allCategoryNames) },
  //       relations: ['parentCategory'],
  //     });

  //     const categoryMap = new Map<string, ProductCategory>();
  //     for (const c of existingCategories)
  //       categoryMap.set(c.name.toLowerCase(), c);

  //     const newParents: any[] = [];

  //     for (const parentName of new Set(categoryPairs.map((r) => r.parent))) {
  //       if (!categoryMap.has(parentName.toLowerCase())) {
  //         newParents.push(
  //           this.productCategoryRepository.create({
  //             name: parentName,
  //             store,
  //             status: true,
  //             category: store.category,
  //           })
  //         );
  //       }
  //     }

  //     if (newParents.length)
  //       await this.productCategoryRepository.save(newParents);

  //     newParents.forEach((c) => categoryMap.set(c.name!.toLowerCase(), c));

  //     const newChildren: any[] = [];
  //     for (const r of categoryPairs) {
  //       const childName = r.child.trim();
  //       if (!childName || categoryMap.has(childName.toLowerCase())) continue;

  //       const parent = categoryMap.get(r.parent.toLowerCase());
  //       if (!parent) continue;

  //       newChildren.push(
  //         this.productCategoryRepository.create({
  //           name: childName,
  //           store,
  //           status: true,
  //           category: store.category,
  //           parentCategory: parent,
  //         })
  //       );
  //     }
  //     if (newChildren.length)
  //       await this.productCategoryRepository.save(newChildren);

  //     newChildren.forEach((c) => categoryMap.set(c.name.toLowerCase(), c));

  //     return await this.processProductSaveFlow(
  //       catalogData,
  //       categoryMap,
  //       store
  //     );
  //   }

  //   if (isUpdateFlow) {
  //     const categoryNames = Array.from(
  //       new Set(
  //         catalogData
  //           .map((r) =>
  //             String(
  //               r['productsubcategory'] ??
  //               r['productcategory'] ??
  //               ''
  //             ).trim()
  //           )
  //           .filter(Boolean)
  //       )
  //     );

  //     const existingCategories = await this.productCategoryRepository.find({
  //       where: { store: { id: store.id }, name: In(categoryNames) },
  //       select: ['id', 'name'],
  //       relations: ['parentCategory'],
  //     });

  //     const categoryMap = new Map<string, ProductCategory>();
  //     existingCategories
  //       .filter((c) => c.parentCategory !== null)
  //       .forEach((c) =>
  //         categoryMap.set(c.name.toLowerCase(), c)
  //       );

  //     return await this.processProductSaveFlow(
  //       catalogData,
  //       categoryMap,
  //       store
  //     );
  //   }
  // }

  // private async processProductSaveFlow(
  //   catalogData: any[],
  //   categoryMap: Map<string, ProductCategory>,
  //   store: Store
  // ) {
  //   const CHUNK_SIZE = 300;

  //   const refCodes = catalogData
  //     .map((r) => String(r['productcode'] ?? '').trim())
  //     .filter(Boolean);

  //   const existingProducts = await this.productRepository.find({
  //     where: { store: { id: store.id }, reference_code: In(refCodes) },
  //     select: ['id', 'reference_code'],
  //   });

  //   const refToExisting = new Map(existingProducts.map((p) => [p.reference_code, p]));
  //   const nowBase = Date.now();
  //   const upsertPayload: Partial<Product>[] = [];

  //   for (let i = 0; i < catalogData.length; i++) {
  //     const row = catalogData[i];

  //     const refCode =
  //       String(row['productcode'] ?? '').trim() || `auto-${nowBase}-${i}`;

  //     const catName = String(
  //       row['productsubcategory'] ?? row['productcategory'] ?? ''
  //     )
  //       .trim()
  //       .toLowerCase();

  //     const category = categoryMap.get(catName);
  //     if (!category) continue;

  //     const price = Number(row['mrp'] ?? 0) || 0;
  //     const gst = Number(row['gst_percentage'] ?? 0) || 0;

  //     const baseProduct: Partial<Product> = {
  //       store: { id: store.id } as Store,
  //       category: { id: category.id } as ProductCategory,
  //       reference_code: refCode,
  //       name: String(row['productname'] ?? '').trim(),
  //       long_description: row['description'] ?? '',
  //       original_price: price,
  //       price,
  //       gst_percentage: gst,
  //       status:
  //         String(row['status'] ?? 'active').trim().toLowerCase() === 'active',
  //       sequence: i + 1,
  //       is_cancellable: true,
  //     };

  //     const existing = refToExisting.get(refCode);
  //     if (existing) baseProduct.id = existing.id;

  //     upsertPayload.push(baseProduct);
  //   }

  //   // ---- SAVE PRODUCTS IN CHUNKS WITH DELAY ----
  //   let savedProducts: Product[] = [];
  //   const productChunks = this.arrayChunk(upsertPayload, CHUNK_SIZE);

  //   for (const chunk of productChunks) {
  //     const result = await this.productRepository.save(chunk);
  //     savedProducts.push(...result);
  //     await this.delay(150); // prevent long DB blocking
  //   }

  //   for (const product of savedProducts) {
  //     product.fid = `${product.id}`;
  //     await this.productRepository.save(product);
  //   }

  //   const refToProduct = new Map(savedProducts.map((p) => [p.reference_code, p]));
  //   const allInfos: Partial<ProductAdditionalInformation>[] = [];
  //   const tagRows: Partial<ProductTag>[] = [];

  //   const uniqueFoodTimings = new Set(
  //     catalogData
  //       .map((r) => String(r['foodtimings'] ?? '').split(','))
  //       .flat()
  //       .map((s) => s.trim())
  //       .filter(Boolean)
  //   );

  //   const allExistingTimings = uniqueFoodTimings.size
  //     ? await this.storeConfigProductTimingsRepository.find({
  //       where: { config: { store: { id: store.id } }, name: In([...uniqueFoodTimings]) },
  //       select: ['id', 'name'],
  //     })
  //     : [];

  //   const timingMap = new Map(allExistingTimings.map((t) => [t.name.toLowerCase(), t]));
  //   const productIdToTimings = new Map<number, StoreConfigProductTimings[]>();

  //   for (const row of catalogData) {
  //     const refCode = String(row['productcode'] ?? '').trim();
  //     const product = refToProduct.get(refCode);
  //     if (!product) continue;

  //     const predefinedTags = String(row['predefinedtags'] ?? '')
  //       .split(',')
  //       .map((s) => s.trim())
  //       .filter(Boolean);

  //     const tags = Array.from(
  //       new Set(
  //         String(row['tags'] ?? '')
  //           .split(',')
  //           .map((s) => s.trim())
  //           .filter(Boolean)
  //       )
  //     );

  //     const foodTimings = String(row['foodtimings'] ?? '')
  //       .split(',')
  //       .map((s) => s.trim().toLowerCase())
  //       .filter(Boolean);

  //     const spiceLevels = String(row['spicelevel'] ?? '')
  //       .split(',')
  //       .map((s) => s.trim())
  //       .filter(Boolean);

  //     const frosting = String(row['frosting'] ?? '')
  //       .split(',')
  //       .map((f) => f.trim())
  //       .filter(Boolean);

  //     const nInfo = {
  //       fat_count: { uom: String(row['fatunit'] ?? 'grams'), value: String(row['fatcount'] ?? '') },
  //       fiber_count: { uom: String(row['fiberunit'] ?? 'grams'), value: String(row['fibercount'] ?? '') },
  //       calorie_count: { uom: String(row['calorieunit'] ?? 'grams'), value: String(row['caloriecount'] ?? '') },
  //       protein_count: { uom: String(row['proteinunit'] ?? 'grams'), value: String(row['proteincount'] ?? '') },
  //       weight_per_serving: { uom: String(row['weightunit'] ?? 'grams'), value: String(row['weightperserving'] ?? '') },
  //       carbohydrates_count: { uom: String(row['carbohydratesunit'] ?? 'grams'), value: String(row['carbohydratescount'] ?? '') },
  //     };

  //     const current = await this.productRepository
  //       .createQueryBuilder('p')
  //       .select('p.product_additional_information_id', 'aid')
  //       .where('p.id = :pid', { pid: product.id })
  //       .getRawOne<{ aid: number | null }>();

  //     if (current?.aid) {
  //       await this.productRepository
  //         .createQueryBuilder()
  //         .update(Product)
  //         .set({ additional_information: null } as any)
  //         .where('id = :pid', { pid: product.id })
  //         .execute();

  //       await this.productAdditionalInformationRepository
  //         .createQueryBuilder()
  //         .delete()
  //         .from(ProductAdditionalInformation)
  //         .where('id = :aid', { aid: current.aid })
  //         .execute();
  //     }

  //     await this.productTagRepository
  //       .createQueryBuilder()
  //       .delete()
  //       .from(ProductTag)
  //       .where('"productId" = :pid', { pid: product.id })
  //       .execute();

  //     allInfos.push({
  //       product: { id: product.id } as Product,
  //       food_type: String(row['foodtype'] ?? 'veg').trim().toLowerCase(),
  //       serving_info: String(row['numberofpeople'] ?? 1),
  //       tags: predefinedTags,
  //       spice_levels: spiceLevels,
  //       frosting,
  //       nutritional_info: nInfo,
  //     });

  //     for (const t of tags) {
  //       tagRows.push({ product: { id: product.id } as Product, name: t });
  //     }

  //     const validTimings = foodTimings
  //       .map((ft) => timingMap.get(ft))
  //       .filter((t): t is StoreConfigProductTimings => !!t);

  //     productIdToTimings.set(product.id, validTimings);
  //   }

  //   const qr = this.dataSource.createQueryRunner();
  //   await qr.connect();
  //   await qr.startTransaction();

  //   try {
  //     // ---- INFO CHUNK SAVE ----
  //     const infoChunks = this.arrayChunk(allInfos, CHUNK_SIZE);
  //     for (const chunk of infoChunks) {
  //       await qr.manager.save(ProductAdditionalInformation, chunk);
  //       await this.delay(120);
  //     }

  //     // ---- TAG CHUNK SAVE ----
  //     const tagChunks = this.arrayChunk(tagRows, CHUNK_SIZE);
  //     for (const chunk of tagChunks) {
  //       await qr.manager.save(ProductTag, chunk);
  //       await this.delay(120);
  //     }

  //     // ---- TIMING SAVE ----
  //     for (const [pid, timings] of productIdToTimings.entries()) {
  //       const product = await qr.manager.findOne(Product, { where: { id: pid }, relations: ['productConfigTimings'] });
  //       if (product) {
  //         product.productConfigTimings = timings;
  //         await qr.manager.save(Product, product);
  //         await this.delay(80);
  //       }
  //     }

  //     await qr.commitTransaction();
  //     return { message: `F&B Bulk Upload completed successfully. ${savedProducts.length} products processed.` };
  //   } catch (err) {
  //     await qr.rollbackTransaction();
  //     throw new BadRequestException(`Error during import: ${err.message}`);
  //   } finally {
  //     await qr.release();
  //   }
  // }

  // private async processProductSaveFlow(
  //   catalogData: any[],
  //   categoryMap: Map<string, ProductCategory>,
  //   store: Store
  // ) {
  //   const CHUNK_SIZE = 500; // Adjust chunk size as needed

  //   const refCodes = catalogData
  //     .map((r) => String(r['productcode'] ?? '').trim())
  //     .filter(Boolean);

  //   const existingProducts = await this.productRepository.find({
  //     where: { store: { id: store.id }, reference_code: In(refCodes) },
  //     select: ['id', 'reference_code'],
  //   });

  //   const refToExisting = new Map(existingProducts.map((p) => [p.reference_code, p]));
  //   const nowBase = Date.now();
  //   const upsertPayload: Partial<Product>[] = [];

  //   for (let i = 0; i < catalogData.length; i++) {
  //     const row = catalogData[i];

  //     const refCode =
  //       String(row['productcode'] ?? '').trim() || `auto-${nowBase}-${i}`;

  //     const catName = String(
  //       row['productsubcategory'] ?? row['productcategory'] ?? ''
  //     )
  //       .trim()
  //       .toLowerCase();

  //     const category = categoryMap.get(catName);
  //     if (!category) continue;

  //     const price = Number(row['mrp'] ?? 0) || 0;
  //     const gst = Number(row['gst_percentage'] ?? 0) || 0;

  //     const baseProduct: Partial<Product> = {
  //       store: { id: store.id } as Store,
  //       category: { id: category.id } as ProductCategory,
  //       reference_code: refCode,
  //       name: String(row['productname'] ?? '').trim(),
  //       long_description: row['description'] ?? '',
  //       original_price: price,
  //       price,
  //       gst_percentage: gst,
  //       status:
  //         String(row['status'] ?? 'active').trim().toLowerCase() === 'active',
  //       sequence: i + 1,
  //       is_cancellable: true,
  //     };

  //     const existing = refToExisting.get(refCode);
  //     if (existing) baseProduct.id = existing.id;

  //     upsertPayload.push(baseProduct);
  //   }

  //   let savedProducts: Product[] = [];
  //   const productChunks = this.arrayChunk(upsertPayload, CHUNK_SIZE);

  //   for (const chunk of productChunks) {
  //     const chunkResult = await this.productRepository.save(chunk);
  //     savedProducts.push(...chunkResult);
  //   }

  //   for (const product of savedProducts) {
  //     product.fid = `${product.id}`;
  //     await this.productRepository.save(product);
  //   }

  //   const refToProduct = new Map(savedProducts.map((p) => [p.reference_code, p]));
  //   const allInfos: Partial<ProductAdditionalInformation>[] = [];
  //   const tagRows: Partial<ProductTag>[] = [];

  //   const uniqueFoodTimings = new Set(
  //     catalogData
  //       .map((r) => String(r['foodtimings'] ?? '').split(','))
  //       .flat()
  //       .map((s) => s.trim())
  //       .filter(Boolean)
  //   );

  //   const allExistingTimings = uniqueFoodTimings.size
  //     ? await this.storeConfigProductTimingsRepository.find({
  //       where: { config: { store: { id: store.id } }, name: In([...uniqueFoodTimings]) },
  //       select: ['id', 'name'],
  //     })
  //     : [];

  //   const timingMap = new Map(allExistingTimings.map((t) => [t.name.toLowerCase(), t]));
  //   const productIdToTimings = new Map<number, StoreConfigProductTimings[]>();

  //   for (const row of catalogData) {
  //     const refCode = String(row['productcode'] ?? '').trim();
  //     const product = refToProduct.get(refCode);
  //     if (!product) continue;

  //     const predefinedTags = String(row['predefinedtags'] ?? '')
  //       .split(',')
  //       .map((s) => s.trim())
  //       .filter(Boolean);

  //     const tags = Array.from(
  //       new Set(
  //         String(row['tags'] ?? '')
  //           .split(',')
  //           .map((s) => s.trim())
  //           .filter(Boolean)
  //       )
  //     );

  //     const foodTimings = String(row['foodtimings'] ?? '')
  //       .split(',')
  //       .map((s) => s.trim().toLowerCase())
  //       .filter(Boolean);

  //     const spiceLevels = String(row['spicelevel'] ?? '')
  //       .split(',')
  //       .map((s) => s.trim())
  //       .filter(Boolean);

  //     const frosting = String(row['frosting'] ?? '')
  //       .split(',')
  //       .map((f) => f.trim())
  //       .filter(Boolean);

  //     const nInfo = {
  //       fat_count: { uom: String(row['fatunit'] ?? 'grams'), value: String(row['fatcount'] ?? '') },
  //       fiber_count: { uom: String(row['fiberunit'] ?? 'grams'), value: String(row['fibercount'] ?? '') },
  //       calorie_count: { uom: String(row['calorieunit'] ?? 'grams'), value: String(row['caloriecount'] ?? '') },
  //       protein_count: { uom: String(row['proteinunit'] ?? 'grams'), value: String(row['proteincount'] ?? '') },
  //       weight_per_serving: { uom: String(row['weightunit'] ?? 'grams'), value: String(row['weightperserving'] ?? '') },
  //       carbohydrates_count: { uom: String(row['carbohydratesunit'] ?? 'grams'), value: String(row['carbohydratescount'] ?? '') },
  //     };
  //     console.log('nInfo: ', nInfo);

  //     const current = await this.productRepository
  //       .createQueryBuilder('p')
  //       .select('p.product_additional_information_id', 'aid')
  //       .where('p.id = :pid', { pid: product.id })
  //       .getRawOne<{ aid: number | null }>();

  //     if (current?.aid) {
  //       await this.productRepository
  //         .createQueryBuilder()
  //         .update(Product)
  //         .set({ additional_information: null } as any)
  //         .where('id = :pid', { pid: product.id })
  //         .execute();

  //       await this.productAdditionalInformationRepository
  //         .createQueryBuilder()
  //         .delete()
  //         .from(ProductAdditionalInformation)
  //         .where('id = :aid', { aid: current.aid })
  //         .execute();
  //       console.log('current: ', current);
  //     }

  //     await this.productTagRepository
  //       .createQueryBuilder()
  //       .delete()
  //       .from(ProductTag)
  //       .where('"productId" = :pid', { pid: product.id })
  //       .execute();

  //     allInfos.push({
  //       product: { id: product.id } as Product,
  //       food_type: String(row['foodtype'] ?? 'veg').trim().toLowerCase(),
  //       serving_info: String(row['numberofpeople'] ?? 1),
  //       tags: predefinedTags,
  //       spice_levels: spiceLevels,
  //       frosting,
  //       nutritional_info: nInfo,
  //     });
  //     console.log('allInfos: ', allInfos);

  //     for (const t of tags) {
  //       console.log('t: ', t);
  //       tagRows.push({ product: { id: product.id } as Product, name: t });
  //     }

  //     const validTimings = foodTimings
  //       .map((ft) => timingMap.get(ft))
  //       .filter((t): t is StoreConfigProductTimings => !!t);

  //     productIdToTimings.set(product.id, validTimings);
  //     console.log('validTimings: ', validTimings);
  //   }

  //   const qr = this.dataSource.createQueryRunner();
  //   console.log('qr: -----connect', qr);
  //   await qr.connect();
  //   console.log('qr: ----------startTransc', qr);
  //   await qr.startTransaction();

  //   try {
  //     const infoChunks = this.arrayChunk(allInfos, CHUNK_SIZE);
  //     for (const chunk of infoChunks) {
  //       await qr.manager.save(ProductAdditionalInformation, chunk);
  //     }

  //     const tagChunks = this.arrayChunk(tagRows, CHUNK_SIZE);
  //     for (const chunk of tagChunks) {
  //       await qr.manager.save(ProductTag, chunk);
  //     }

  //     for (const [pid, timings] of productIdToTimings.entries()) {
  //       const product = await qr.manager.findOne(Product, { where: { id: pid }, relations: ['productConfigTimings'] });
  //       if (product) {
  //         product.productConfigTimings = timings;
  //         await qr.manager.save(Product, product);
  //       }
  //     }

  //     console.log('qr: ---------------endTransc', qr);
  //     await qr.commitTransaction();
  //     return { message: `F&B Bulk Upload completed successfully. ${savedProducts.length} products processed.` };
  //   } catch (err) {
  //     await qr.rollbackTransaction();
  //     console.log('err.message: ', err.message);
  //     throw new BadRequestException(`Error during import: ${err.message}`);
  //   } finally {
  //     await qr.release();
  //   }
  // }



  // private async processProductSaveFlow(
  //   catalogData: any[],
  //   categoryMap: Map<string, ProductCategory>,
  //   store: Store
  // ) {
  //   const refCodes = catalogData
  //     .map((r) => String(r['productcode'] ?? '').trim())
  //     .filter(Boolean);

  //   const existingProducts = await this.productRepository.find({
  //     where: { store: { id: store.id }, reference_code: In(refCodes) },
  //     select: ['id', 'reference_code'],
  //   });

  //   const refToExisting = new Map(existingProducts.map((p) => [p.reference_code, p]));
  //   const nowBase = Date.now();
  //   const upsertPayload: Partial<Product>[] = [];

  //   for (let i = 0; i < catalogData.length; i++) {
  //     const row = catalogData[i];

  //     const refCode =
  //       String(row['productcode'] ?? '').trim() || `auto-${nowBase}-${i}`;

  //     const catName = String(
  //       row['productsubcategory'] ?? row['productcategory'] ?? ''
  //     )
  //       .trim()
  //       .toLowerCase();

  //     const category = categoryMap.get(catName);
  //     if (!category) continue;

  //     const price = Number(row['mrp'] ?? 0) || 0;
  //     const gst = Number(row['gst_percentage'] ?? 0) || 0;

  //     const baseProduct: Partial<Product> = {
  //       store: { id: store.id } as Store,
  //       category: { id: category.id } as ProductCategory,
  //       reference_code: refCode,
  //       name: String(row['productname'] ?? '').trim(),
  //       long_description: row['description'] ?? '',
  //       original_price: price,
  //       price,
  //       gst_percentage: gst,
  //       status:
  //         String(row['status'] ?? 'active').trim().toLowerCase() === 'active',
  //       sequence: i + 1,
  //       is_cancellable: true,
  //     };

  //     const existing = refToExisting.get(refCode);
  //     if (existing) baseProduct.id = existing.id;

  //     upsertPayload.push(baseProduct);
  //   }

  //   const savedProducts = await this.productRepository.save(upsertPayload);

  //   for (const product of savedProducts) {
  //     product.fid = `${product.id}`;
  //     await this.productRepository.save(product);
  //   }

  //   const refToProduct = new Map(savedProducts.map((p) => [p.reference_code, p]));
  //   const allInfos: Partial<ProductAdditionalInformation>[] = [];
  //   const tagRows: Partial<ProductTag>[] = [];

  //   const uniqueFoodTimings = new Set(
  //     catalogData
  //       .map((r) => String(r['foodtimings'] ?? '').split(','))
  //       .flat()
  //       .map((s) => s.trim())
  //       .filter(Boolean)
  //   );

  //   const allExistingTimings = uniqueFoodTimings.size
  //     ? await this.storeConfigProductTimingsRepository.find({
  //       where: { config: { store: { id: store.id } }, name: In([...uniqueFoodTimings]) },
  //       select: ['id', 'name'],
  //     })
  //     : [];

  //   const timingMap = new Map(allExistingTimings.map((t) => [t.name.toLowerCase(), t]));
  //   const productIdToTimings = new Map<number, StoreConfigProductTimings[]>();

  //   for (const row of catalogData) {
  //     const refCode = String(row['productcode'] ?? '').trim();
  //     const product = refToProduct.get(refCode);
  //     if (!product) continue;

  //     const predefinedTags = String(row['predefinedtags'] ?? '')
  //       .split(',')
  //       .map((s) => s.trim())
  //       .filter(Boolean);

  //     const tags = Array.from(
  //       new Set(
  //         String(row['tags'] ?? '')
  //           .split(',')
  //           .map((s) => s.trim())
  //           .filter(Boolean)
  //       )
  //     );

  //     const foodTimings = String(row['foodtimings'] ?? '')
  //       .split(',')
  //       .map((s) => s.trim().toLowerCase())
  //       .filter(Boolean);

  //     const spiceLevels = String(row['spicelevel'] ?? '')
  //       .split(',')
  //       .map((s) => s.trim())
  //       .filter(Boolean);

  //     const frosting = String(row['frosting'] ?? '')
  //       .split(',')
  //       .map((f) => f.trim())
  //       .filter(Boolean);

  //     const nInfo = {
  //       fat_count: { uom: String(row['fatunit'] ?? 'grams'), value: String(row['fatcount'] ?? '') },
  //       fiber_count: { uom: String(row['fiberunit'] ?? 'grams'), value: String(row['fibercount'] ?? '') },
  //       calorie_count: { uom: String(row['calorieunit'] ?? 'grams'), value: String(row['caloriecount'] ?? '') },
  //       protein_count: { uom: String(row['proteinunit'] ?? 'grams'), value: String(row['proteincount'] ?? '') },
  //       weight_per_serving: { uom: String(row['weightunit'] ?? 'grams'), value: String(row['weightperserving'] ?? '') },
  //       carbohydrates_count: { uom: String(row['carbohydratesunit'] ?? 'grams'), value: String(row['carbohydratescount'] ?? '') },
  //     };

  //     const current = await this.productRepository
  //       .createQueryBuilder('p')
  //       .select('p.product_additional_information_id', 'aid')
  //       .where('p.id = :pid', { pid: product.id })
  //       .getRawOne<{ aid: number | null }>();

  //     if (current?.aid) {
  //       await this.productRepository
  //         .createQueryBuilder()
  //         .update(Product)
  //         .set({ additional_information: null } as any)
  //         .where('id = :pid', { pid: product.id })
  //         .execute();

  //       await this.productAdditionalInformationRepository
  //         .createQueryBuilder()
  //         .delete()
  //         .from(ProductAdditionalInformation)
  //         .where('id = :aid', { aid: current.aid })
  //         .execute();
  //     }

  //     await this.productTagRepository
  //       .createQueryBuilder()
  //       .delete()
  //       .from(ProductTag)
  //       .where('"productId" = :pid', { pid: product.id })
  //       .execute();

  //     allInfos.push({
  //       product: { id: product.id } as Product,
  //       food_type: String(row['foodtype'] ?? 'veg').trim().toLowerCase(),
  //       serving_info: String(row['numberofpeople'] ?? 1),
  //       tags: predefinedTags,
  //       spice_levels: spiceLevels,
  //       frosting,
  //       nutritional_info: nInfo,
  //     });

  //     for (const t of tags) {
  //       tagRows.push({ product: { id: product.id } as Product, name: t });
  //     }

  //     const validTimings = foodTimings
  //       .map((ft) => timingMap.get(ft))
  //       .filter((t): t is StoreConfigProductTimings => !!t);

  //     productIdToTimings.set(product.id, validTimings);
  //   }

  //   const qr = this.dataSource.createQueryRunner();
  //   await qr.connect();
  //   await qr.startTransaction();

  //   try {
  //     if (allInfos.length) await qr.manager.save(ProductAdditionalInformation, allInfos);
  //     if (tagRows.length) await qr.manager.save(ProductTag, tagRows);

  //     for (const [pid, timings] of productIdToTimings.entries()) {
  //       const product = await qr.manager.findOne(Product, { where: { id: pid }, relations: ['productConfigTimings'] });
  //       if (product) {
  //         product.productConfigTimings = timings;
  //         await qr.manager.save(Product, product);
  //       }
  //     }

  //     await qr.commitTransaction();
  //     return { message: `F&B Bulk Upload completed successfully. ${savedProducts.length} products processed.` };
  //   } catch (err) {
  //     await qr.rollbackTransaction();
  //     throw new BadRequestException(`Error during import: ${err.message}`);
  //   } finally {
  //     await qr.release();
  //   }
  // }

  // Assume necessary imports (Express, XLSX, TypeORM decorators, repositories, and entities) are present.

  // NOTE: I've removed the private delay method as it's no longer needed.
  // private delay(ms: number) {
  //   return new Promise((resolve) => setTimeout(resolve, ms));
  // }

  private arrayChunk<T>(array: T[], size: number): T[][] {
    const chunks: T[][] = [];
    for (let i = 0; i < array.length; i += size) {
      chunks.push(array.slice(i, i + size));
    }
    return chunks;
  }

  async fAndbBulkUpload(
    file: Express.Multer.File,
    storeId: number,
    orgCode?: string,
    errorFileRequired: boolean = false
  ): Promise<ResponseDto<any> | StreamableFile> {
    if (!file) throw new BadRequestException('No file uploaded');

    // Use a library like 'XLSX' (already in use)
    const workbook = XLSX.read(file.buffer, { type: 'buffer' });
    const menuSheet = workbook.Sheets['Menu'] ?? null;
    const catalogSheet = workbook.Sheets['Catalog'];

    if (!catalogSheet)
      throw new BadRequestException('Catalog sheet is required');

    const normalizeHeaders = (data: any[]) =>
      data.map((row) =>
        Object.keys(row).reduce((acc, key) => {
          const normalizedKey = key
            .toString()
            .trim()
            .toLowerCase()
            .replace(/\s+/g, '');
          acc[normalizedKey] = row[key];
          return acc;
        }, {} as Record<string, any>)
      );

    const catalogData = normalizeHeaders(
      XLSX.utils.sheet_to_json(catalogSheet, { range: 2 })
    );
    if (!catalogData.length)
      throw new BadRequestException('Catalog sheet is empty');

    // Use QueryBuilder to avoid eager loading cascades that cause performance issues
    // Only select what we need: store fields and category name
    // This prevents loading productCategories, fieldAttributes, and other eager relations
    const store = await this.storeRepository
      .createQueryBuilder('store')
      .leftJoinAndSelect('store.category', 'category')
      .where('store.id = :storeId', { storeId })
      .select([
        'store.id',
        'store.name',
        'store.organization_code',
        'store.status',
        'category.id',
        'category.name',
      ])
      .getOne();

    if (!store) throw new BadRequestException(`Store with id ${storeId} not found`);
    if (store.organization_code !== orgCode)
      throw new BadRequestException(
        `Store does not belong to organization "${orgCode}"`
      );
    if (store.category?.name !== 'F&B')
      throw new BadRequestException('Store must belong to category "F&B"');

    const isCreateFlow = !!menuSheet;
    const isUpdateFlow = !menuSheet;

    if (isCreateFlow) {
      const menuData = normalizeHeaders(
        XLSX.utils.sheet_to_json(menuSheet, { range: 2 })
      );
      if (!menuData.length)
        throw new BadRequestException('Menu sheet is empty');

      const categoryPairs = menuData
        .map((r) => ({
          parent: String(r['productcategory'] ?? '').trim(),
          child: String(r['productsubcategory'] ?? '').trim(),
        }))
        .filter((r) => !!r.parent);

      const allCategoryNames = Array.from(
        new Set(
          categoryPairs.flatMap((r) => [r.parent, r.child]).filter(Boolean)
        )
      );

      const existingCategories = await this.productCategoryRepository.find({
        where: { store: { id: store.id }, name: In(allCategoryNames) },
        relations: ['parentCategory'],
      });

      const categoryMap = new Map<string, ProductCategory>();
      for (const c of existingCategories)
        categoryMap.set(c.name.toLowerCase(), c);

      const newParents: any[] = [];

      for (const parentName of new Set(categoryPairs.map((r) => r.parent))) {
        if (!categoryMap.has(parentName.toLowerCase())) {
          newParents.push(
            this.productCategoryRepository.create({
              name: parentName,
              store,
              status: true,
              category: store.category,
            })
          );
        }
      }

      if (newParents.length)
        await this.productCategoryRepository.save(newParents);

      newParents.forEach((c) => categoryMap.set(c.name!.toLowerCase(), c));

      const newChildren: any[] = [];
      for (const r of categoryPairs) {
        const childName = r.child.trim();
        if (!childName || categoryMap.has(childName.toLowerCase())) continue;

        const parent = categoryMap.get(r.parent.toLowerCase());
        if (!parent) continue;

        newChildren.push(
          this.productCategoryRepository.create({
            name: childName,
            store,
            status: true,
            category: store.category,
            parentCategory: parent,
          })
        );
      }
      if (newChildren.length)
        await this.productCategoryRepository.save(newChildren);

      newChildren.forEach((c) => categoryMap.set(c.name.toLowerCase(), c));

      const result = await this.processProductSaveFlow(
        catalogData,
        categoryMap,
        store,
        errorFileRequired
      );
      return result;
    }

    if (isUpdateFlow) {
      const categoryNames = Array.from(
        new Set(
          catalogData
            .map((r) =>
              String(
                r['productsubcategory'] ??
                r['productcategory'] ??
                ''
              ).trim()
            )
            .filter(Boolean)
        )
      );

      const existingCategories = await this.productCategoryRepository.find({
        where: { store: { id: store.id }, name: In(categoryNames) },
        select: ['id', 'name'],
        relations: ['parentCategory'],
      });

      const categoryMap = new Map<string, ProductCategory>();
      existingCategories
        .filter((c) => c.parentCategory !== null)
        .forEach((c) =>
          categoryMap.set(c.name.toLowerCase(), c)
        );

      const result = await this.processProductSaveFlow(
        catalogData,
        categoryMap,
        store,
        errorFileRequired
      );
      return result;
    }
    
    // This should never be reached, but TypeScript needs it
    throw new BadRequestException('Invalid upload flow');
  }

  private async processProductSaveFlow(
    catalogData: any[],
    categoryMap: Map<string, ProductCategory>,
    store: Store,
    errorFileRequired: boolean = false
  ): Promise<ResponseDto<any> | StreamableFile> {
    const CHUNK_SIZE = 300;

    const refCodes = catalogData
      .map((r) => String(r['productcode'] ?? '').trim())
      .filter(Boolean);

    // --- FIX APPLIED HERE: Use QueryBuilder to select the raw foreign key ID ---
    // We cast the result to ensure TypeScript recognizes the raw column name.
    let existingProducts: (Product & { product_additional_information_id: number | null })[] = [];
    
    // Only query existing products if refCodes array is not empty
    // Empty array in IN clause causes SQL syntax error: IN ()
    if (refCodes.length > 0) {
      existingProducts = await this.productRepository
        .createQueryBuilder('product')
        .select(['product.id', 'product.reference_code', 'product.product_additional_information_id'])
        .where('product.storeId = :storeId', { storeId: store.id }) // Use raw FK for store for consistency
        .andWhere('product.reference_code IN (:...refCodes)', { refCodes })
        .getRawMany() as (Product & { product_additional_information_id: number | null })[];
    }

    const refToExisting = new Map(existingProducts.map((p) => [p.reference_code, p]));
    const nowBase = Date.now();
    const upsertPayload: Partial<Product>[] = [];
    // Track which row indices correspond to which products (for mapping back later)
    const rowIndexToRefCode = new Map<number, string>();
    const errors: Array<{ row: number; errors: { [key: string]: string }; rowData: any }> = [];

    for (let i = 0; i < catalogData.length; i++) {
      const row = catalogData[i];
      const rowErrors: { [key: string]: string } = {};

      const refCode =
        String(row['productcode'] ?? '').trim() || `auto-${nowBase}-${i}`;

      // Validate required fields
      const productName = String(row['productname'] ?? '').trim();
      if (!productName) {
        rowErrors['productname'] = 'Product name is required';
      }

      const description = String(row['description'] ?? '').trim();
      if (!description) {
        rowErrors['description'] = 'Description is required';
      }

      const catName = String(
        row['productsubcategory'] ?? row['productcategory'] ?? ''
      )
        .trim()
        .toLowerCase();

      if (!catName) {
        rowErrors['category'] = 'Product category or subcategory is required';
      }

      const category = categoryMap.get(catName);
      if (!category && catName) {
        rowErrors['category'] = `Product category '${catName}' not found`;
      }

      // Validate numeric fields
      const mrpValue = row['mrp'];
      let price = 0;
      if (mrpValue === undefined || mrpValue === null || mrpValue === '') {
        rowErrors['mrp'] = 'MRP is required';
      } else {
        const numPrice = Number(mrpValue);
        if (isNaN(numPrice) || numPrice < 0) {
          rowErrors['mrp'] = 'MRP must be a valid positive number';
        } else {
          price = numPrice;
        }
      }

      const gstValue = row['gst_percentage'];
      let gst = 0;
      if (gstValue === undefined || gstValue === null || gstValue === '') {
        rowErrors['gst_percentage'] = 'GST percentage is required';
      } else {
        const numGst = Number(gstValue);
        if (isNaN(numGst) || numGst < 0 || numGst > 100) {
          rowErrors['gst_percentage'] = 'GST percentage must be a valid number between 0 and 100';
        } else {
          gst = numGst;
        }
      }

      // Validate food type (now required)
      const foodType = String(row['foodtype'] ?? '').trim().toLowerCase();
      
      if (!foodType) {
        rowErrors['foodtype'] = 'Food type is required';
      } else if (!['veg', 'non-veg', 'vegan', 'egg'].includes(foodType)) {
        rowErrors['foodtype'] = 'Food type must be one of: veg, non-veg, vegan, egg';
      }

      // If there are errors, collect them and continue to check all rows
      if (Object.keys(rowErrors).length > 0) {
        errors.push({
          row: i + 2, // +2 because Excel rows start at 1 and header is row 1
          errors: rowErrors,
          rowData: row,
        });
        continue;
      }

      // If category is still not found after validation, add error
      if (!category) {
        errors.push({
          row: i + 2,
          errors: { category: `Product category '${catName}' not found` },
          rowData: row,
        });
        continue;
      }

      // Store the mapping of row index to refCode (even if auto-generated)
      rowIndexToRefCode.set(i, refCode);

      const baseProduct: Partial<Product> = {
        store: { id: store.id } as Store,
        category: { id: category.id } as ProductCategory,
        reference_code: refCode,
        name: productName,
        long_description: description,
        original_price: price,
        price,
        gst_percentage: gst,
        status:
          String(row['status'] ?? 'active').trim().toLowerCase() === 'active',
        sequence: i + 1,
        is_cancellable: true,
      };

      const existing = refToExisting.get(refCode);
      if (existing) baseProduct.id = existing.id;

      upsertPayload.push(baseProduct);
    }

    // --- VALIDATION CHECK: Handle errors based on errorFileRequired flag ---
    if (errors.length > 0) {
      // If error_file_require is true, return Excel file
      if (errorFileRequired) {
        // Generate error summary Excel
        const errorBuffer = ExcelErrorHandler.generateErrorSummaryExcel(
          catalogData,
          errors,
          store.id,
          store.name,
        );

        // Create StreamableFile for automatic download
        const stream = Readable.from(errorBuffer);
        // Sanitize store name for filename (remove special characters)
        const sanitizedStoreName = (store.name || `Store-${store.id}`)
          .replace(/[^a-zA-Z0-9-_]/g, '-')
          .replace(/-+/g, '-')
          .substring(0, 50); // Limit length
        return new StreamableFile(stream, {
          type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          disposition: `attachment; filename="bulk-upload-errors-${sanitizedStoreName}-${Date.now()}.xlsx"`,
        });
      } else {
        // Backward compatibility: Return JSON response with error details
        const errorMessage = `Validation failed for ${errors.length} row(s). Please fix the errors and try again.`;
        throw new BadRequestException(
          new ResponseDto(false, errorMessage, 400, {
            totalRows: catalogData.length,
            errorCount: errors.length,
            validRows: 0,
            errors: errors.map((e) => ({
              row: e.row,
              errors: e.errors,
              rowData: e.rowData,
            })),
          })
        );
      }
    }

    // --- 1. SAVE PRODUCTS IN CHUNKS (only valid products) ---
    let savedProducts: Product[] = [];
    const productChunks = this.arrayChunk(upsertPayload, CHUNK_SIZE);

    for (const chunk of productChunks) {
      const result = await this.productRepository.save(chunk);
      savedProducts.push(...result);
    }

    // --- 2. BULK UPDATE PRODUCT 'fid' (Performance Improvement) ---
    const savedProductIds = savedProducts.map(p => p.id);
    if (savedProductIds.length > 0) {
      const caseStatement = savedProducts
        .map((p) => `WHEN id = ${p.id} THEN '${p.id}'`)
        .join(' ');

      await this.productRepository
        .createQueryBuilder()
        .update(Product)
        .set({ fid: () => `CASE ${caseStatement} END` } as any)
        .where('id IN (:...ids)', { ids: savedProductIds })
        .execute();
    }

    // Create mapping from reference_code to product
    // Note: refCode is always set (auto-generated if empty), so we can safely use it
    const refToProduct = new Map(savedProducts.map((p) => [p.reference_code, p]));
    
    const allInfos: Partial<ProductAdditionalInformation>[] = [];
    const tagRows: Partial<ProductTag>[] = [];

    const uniqueFoodTimings = new Set(
      catalogData
        .map((r) => String(r['foodtimings'] ?? '').split(','))
        .flat()
        .map((s) => s.trim())
        .filter(Boolean)
    );

    const allExistingTimings = uniqueFoodTimings.size
      ? await this.storeConfigProductTimingsRepository.find({
        where: { config: { store: { id: store.id } }, name: In([...uniqueFoodTimings]) },
        select: ['id', 'name'],
      })
      : [];

    const timingMap = new Map(allExistingTimings.map((t) => [t.name.toLowerCase(), t]));
    const productIdToTimings = new Map<number, StoreConfigProductTimings[]>();

    // --- 3. BULK DELETE EXISTING INFO AND TAGS (Pre-transaction Cleanup) ---
    // --- FIX APPLIED HERE: The type casting on existingProducts makes this work ---
    const existingAdditionalInfoIds = existingProducts
      .map(p => p.product_additional_information_id) // No error now
      .filter((id): id is number => id !== null);

    const productIdsToCleanup = existingProducts.map(p => p.id);

    if (existingAdditionalInfoIds.length) {
      // 3a. Nullify reference on Product table
      await this.productRepository
        .createQueryBuilder()
        .update(Product)
        .set({ additional_information: null } as any)
        .where('id IN (:...pids)', { pids: productIdsToCleanup })
        .execute();

      // 3b. Delete the actual ProductAdditionalInformation records
      await this.productAdditionalInformationRepository
        .createQueryBuilder()
        .delete()
        .from(ProductAdditionalInformation)
        .where('id IN (:...aids)', { aids: existingAdditionalInfoIds })
        .execute();
    }

    if (productIdsToCleanup.length) {
      // 3c. Delete all existing ProductTags for these products
      await this.productTagRepository
        .createQueryBuilder()
        .delete()
        .from(ProductTag)
        .where('"productId" IN (:...pids)', { pids: productIdsToCleanup })
        .execute();
    }
    // --- END OF BULK DELETE ---

    // Prepare Payload for Insert
    for (let rowIndex = 0; rowIndex < catalogData.length; rowIndex++) {
      const row = catalogData[rowIndex];
      
      // Get the refCode that was used for this row (either original or auto-generated)
      const refCode = rowIndexToRefCode.get(rowIndex);
      if (!refCode) continue; // Skip if this row was skipped (category not found)
      
      const product = refToProduct.get(refCode);
      if (!product) continue;

      const predefinedTags = String(row['predefinedtags'] ?? '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      // ... rest of the preparation logic (tags, foodTimings, etc.) ...
      const tags = Array.from(
        new Set(
          String(row['tags'] ?? '')
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
        )
      );

      const foodTimings = String(row['foodtimings'] ?? '')
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);

      const spiceLevels = String(row['spicelevel'] ?? '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      const frosting = String(row['frosting'] ?? '')
        .split(',')
        .map((f) => f.trim())
        .filter(Boolean);

      const nInfo = {
        fat_count: { uom: String(row['fatunit']), value: String(row['fatcount'] ?? '') },
        fiber_count: { uom: String(row['fiberunit']), value: String(row['fibercount'] ?? '') },
        calorie_count: { uom: String(row['calorieunit']), value: String(row['caloriecount'] ?? '') },
        protein_count: { uom: String(row['proteinunit']), value: String(row['proteincount'] ?? '') },
        weight_per_serving: { uom: String(row['weightunit']), value: String(row['weightperserving'] ?? '') },
        carbohydrates_count: { uom: String(row['carbohydratesunit']), value: String(row['carbohydratescount'] ?? '') },
      };

      allInfos.push({
        product: { id: product.id } as Product,
        food_type: String(row['foodtype'] ?? 'veg').trim().toLowerCase(),
        serving_info: String(row['numberofpeople'] ?? 1),
        tags: predefinedTags,
        spice_levels: spiceLevels,
        frosting,
        nutritional_info: nInfo,
      });

      for (const t of tags) {
        tagRows.push({ product: { id: product.id } as Product, name: t });
      }

      const validTimings = foodTimings
        .map((ft) => timingMap.get(ft))
        .filter((t): t is StoreConfigProductTimings => !!t);

      productIdToTimings.set(product.id, validTimings);
    }

    // --- 4. START TRANSACTION FOR FINAL SAVES ---
    const qr = this.dataSource.createQueryRunner();
    await qr.connect();
    await qr.startTransaction();

    try {
      // INFO CHUNK SAVE
      const infoChunks = this.arrayChunk(allInfos, CHUNK_SIZE);
      for (const chunk of infoChunks) {
        await qr.manager.save(ProductAdditionalInformation, chunk);
      }

      // TAG CHUNK SAVE
      const tagChunks = this.arrayChunk(tagRows, CHUNK_SIZE);
      for (const chunk of tagChunks) {
        await qr.manager.save(ProductTag, chunk);
      }

      // TIMING SAVE 
      for (const [pid, timings] of productIdToTimings.entries()) {
        const product = await qr.manager.findOne(Product, { where: { id: pid }, relations: ['productConfigTimings'] });
        if (product) {
          product.productConfigTimings = timings;
          await qr.manager.save(Product, product);
        }
      }

      await qr.commitTransaction();
      
      // Return success response
      return new ResponseDto(
        true,
        `F&B Bulk Upload completed successfully. ${savedProducts.length} products processed.`,
        200,
        {
          totalRows: catalogData.length,
          validRows: savedProducts.length,
          errorCount: 0,
          processedProducts: savedProducts.length,
        }
      ) as any; // Type assertion needed for union return type
    } catch (err) {
      await qr.rollbackTransaction();
      throw new BadRequestException(`Error during import: ${err.message}`);
    } finally {
      await qr.release();
    }
  }

  async exportProductsToExcel(storeId: number) {
    const store = await this.storeRepository.findOne({ where: { id: storeId } });
    if (!store) throw new NotFoundException(`Store with ID ${storeId} not found`);

    const products = await this.productRepository.find({
      where: { store: { id: storeId } },
      relations: ['category', 'category.parentCategory', 'additional_information', 'tags'],
    });

    if (products.length === 0)
      throw new NotFoundException(`No products found for store ID ${storeId}`);

    const templatePath = path.join(__dirname, '../templates/Tazty - F&B Product Catalog.xlsx');
    const workbook = XLSX.readFile(templatePath, { cellStyles: true });
    const sheet = workbook.Sheets['Catalog'];
    if (!sheet) throw new Error('Catalog sheet not found');

    const originalCols = sheet['!cols'] ? [...sheet['!cols']] : [];
    const originalMerges = sheet['!merges'] ? [...sheet['!merges']] : [];

    const exportData = products.map((p) => {
      const nInfo = (p.additional_information?.nutritional_info ?? {}) as any;
      return {
        ProductCode: p.reference_code ?? '',
        'Product Name': p.name ?? '',
        Description: p.long_description ?? '',
        'Product Category': p.category?.parentCategory?.name ?? '',
        'Product Sub Category': p.category?.name ?? '',
        MRP: p.price ?? 0,
        GST_Percentage: p.gst_percentage ?? 0,
        'Food type': p.additional_information?.food_type ?? '',
        'Number of People': p.additional_information?.serving_info ?? '',
        'Food timings': p.productConfigTimings?.map(t => t.name).join(', ') ?? '',
        'Weight Per Serving': nInfo.weight_per_serving?.value ?? '',
        'Weight unit': nInfo.weight_per_serving?.uom ?? '',
        'Protein Count': nInfo.protein_count?.value ?? '',
        'Protein unit': nInfo.protein_count?.uom ?? '',
        'Carbohydrates Count': nInfo.carbohydrates_count?.value ?? '',
        'Carbohydrates unit': nInfo.carbohydrates_count?.uom ?? '',
        'Fat Count': nInfo.fat_count?.value ?? '',
        'Fat unit': nInfo.fat_count?.uom ?? '',
        'Fiber Count': nInfo.fiber_count?.value ?? '',
        'Fiber unit': nInfo.fiber_count?.uom ?? '',
        'Calorie Count': nInfo.calorie_count?.value ?? '',
        'Calorie unit': nInfo.calorie_count?.uom ?? '',
        'Spice level': (p.additional_information?.spice_levels ?? []).join(', '),
        Frosting: (p.additional_information?.frosting ?? []).join(', '),
        'Predefined Tags': p.additional_information?.tags?.join(', ') ?? '',
        Tags: p.tags?.map((t) => t.name).join(', ') ?? '',
      };
    });

    sheet['!ref'] = sheet['!ref'] || 'A1:Z1000';

    XLSX.utils.sheet_add_json(sheet, exportData, {
      origin: { r: 3, c: 0 },
      skipHeader: true,
    });

    const blueHeaderStyle = {
      fill: { patternType: 'solid', fgColor: { rgb: '00A2E8' } }, // Darker Sky Blue
      font: { color: { rgb: '000000' }, bold: true }, // Black bold text
      alignment: { horizontal: 'center', vertical: 'center' },
      border: {
        top: { style: 'thin', color: { rgb: '000000' } },
        bottom: { style: 'thin', color: { rgb: '000000' } },
        left: { style: 'thin', color: { rgb: '000000' } },
        right: { style: 'thin', color: { rgb: '000000' } },
      },
    };

    const range = XLSX.utils.decode_range('A1:Z2');
    for (let R = range.s.r; R <= range.e.r; ++R) {
      for (let C = range.s.c; C <= range.e.c; ++C) {
        const cellRef = XLSX.utils.encode_cell({ r: R, c: C });
        if (!sheet[cellRef]) continue;
        sheet[cellRef].s = blueHeaderStyle;
      }
    }

    sheet['!cols'] = originalCols;
    sheet['!merges'] = originalMerges;

    // Save locally
    // const exportDir = path.join(__dirname, '../exports');
    // if (!fs.existsSync(exportDir)) fs.mkdirSync(exportDir, { recursive: true });
    // const filePath = path.join(exportDir, `products-store-${storeId}.xlsx`);

    // // XLSX.writeFile(workbook, filePath, { cellStyles: true });
    // XLSX.writeFile(workbook, filePath);

    // console.log(`Excel exported successfully: ${filePath}`);
    // return filePath;

    const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });

    const stream = Readable.from(buffer);
    return new StreamableFile(stream, {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      disposition: `attachment; filename="products-store-${storeId}.xlsx"`,
    });
  }

}
