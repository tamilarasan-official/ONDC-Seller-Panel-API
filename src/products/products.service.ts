import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import {
  CreateProductCustomizationDto,
  CreateProductDto,
  UpdateProductCustomizationDto,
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
import { ProductCustomization } from './entities/product-customization.entity';
import { ProductCustomizationAddon } from './entities/product-customization-addon.entity';
import { CustomizationCategory } from 'src/customization-categories/entities/customization-category.entity';
import { ProductVariantDto } from './dto/product-variant.dto';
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

    @InjectRepository(ProductCustomization)
    private readonly productCustomizationRepository: Repository<ProductCustomization>,

    @InjectRepository(ProductCustomizationAddon)
    private readonly productCustomizationAddonRepository: Repository<ProductCustomizationAddon>,

    @InjectRepository(CustomizationCategory)
    private readonly customizationCategoryRepository: Repository<CustomizationCategory>,

    @InjectRepository(ProductVariantCombination)
    private readonly productVariantCombinationRepository: Repository<ProductVariantCombination>,

    @InjectRepository(Category)
    private readonly categoryRepository: Repository<Category>,

    private readonly uploadService: UploadService,
    private readonly fieldAttributeService: FieldAttributeService,
  ) {}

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

  async findAll(page: number = 1, limit: number = 10, storeId?: number) {
    const query = this.productRepository
      .createQueryBuilder('product')
      .leftJoinAndSelect('product.category', 'category')
      .leftJoinAndSelect('product.variants', 'variants')
      .orderBy('product.id', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    if (storeId) {
      query.where('product.storeId = :storeId', { storeId });
    }

    const [results, total] = await query.getManyAndCount();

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
      .leftJoinAndSelect('variants.combinations', 'combinations')
      .leftJoinAndSelect('combinations.attribute', 'attribute')
      .leftJoinAndSelect('combinations.variant', 'variant')
      .leftJoinAndSelect('product.customizations', 'customizations')
      .leftJoinAndSelect(
        'customizations.customizationCategory',
        'customization_category',
      )
      .leftJoinAndSelect('customizations.addons', 'customization_addons')
      .leftJoinAndSelect(
        'customization_addons.customizationCategory',
        'customization_addon_customization_category',
      )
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
        'inventory',
        'manufacturer',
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
            console.log('Processing variant data:', variantData);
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
              console.log('Creating new variant', restVariant);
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
              console.log('New variant created', variant);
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

  async customizationList(id: number) {
    const customizations = await this.productCustomizationRepository.find({
      where: { product: { id: id } },
      relations: [
        'customizationCategory',
        'customizationCategory.config',
        'product',
        'product.store',
        'addons',
        'addons.customizationCategory',
        'addons.customizationCategory.config',
      ],
    });

    if (!customizations || customizations.length === 0) {
      return new ResponseDto(false, 'No customization items found', 400);
    }

    const result = DtoFactory.productCustomizationDtoArray(customizations);

    return new ResponseDto(
      true,
      'Product customization items retireved successfully',
      200,
      result,
    );
  }

  async customizationView(id: number, customization_id: number) {
    const customization = await this.productCustomizationRepository.findOne({
      where: { product: { id: id }, id: customization_id },
      relations: [
        'customizationCategory',
        'customizationCategory.config',
        'product',
        'product.store',
        'addons',
        'addons.customizationCategory',
        'addons.customizationCategory.config',
      ],
    });

    if (!customization) {
      return new ResponseDto(false, 'Customization item not found', 404);
    }

    const result = DtoFactory.productCustomizationDto(customization);

    return new ResponseDto(
      true,
      'Customization item retrieved successfully',
      200,
      result,
    );
  }

  async customizationCreate(
    id: number,
    createProductCustomizationDto: CreateProductCustomizationDto,
    files: Express.Multer.File[],
  ) {
    const { addons, ...restDto } = createProductCustomizationDto;

    const product = await this.productRepository.findOne({
      where: { id: id },
      relations: ['store'],
    });

    if (!product) {
      throw new ResponseDto(false, 'Product not found', 404);
    }

    const category = await this.customizationCategoryRepository.findOne({
      where: { id: restDto.customization_category_id },
    });

    if (!category) {
      throw new ResponseDto(false, 'Customization category not found', 404);
    }

    const customizationDir = `stores/${product.store.id}/products/${product.id}/customizations`;

    let imagePath: string | undefined = undefined;
    const imageFile = files.find((f) => f.fieldname === 'image');
    if (imageFile) {
      imagePath = await this.uploadFile(imageFile, customizationDir, '');
    }

    const customization = this.productCustomizationRepository.create({
      ...restDto,
      product: product,
      customizationCategory: category,
      ...(imagePath ? { image: imagePath } : null),
    });

    const savedCustomization =
      await this.productCustomizationRepository.save(customization);

    if (addons && addons.length > 0) {
      await Promise.all(
        addons.map(async (addon) => {
          const addonCategory =
            await this.customizationCategoryRepository.findOne({
              where: { id: addon.customization_category_id },
            });

          if (!addonCategory) {
            throw new ResponseDto(
              false,
              'Customization category not found',
              404,
            );
          }

          const savedAddons = this.productCustomizationAddonRepository.create({
            productCustomization: savedCustomization,
            customizationCategory: addonCategory,
          });

          await this.productCustomizationAddonRepository.save(savedAddons);
        }),
      );
    }

    const customizationData = await this.productCustomizationRepository.findOne(
      {
        where: { id: savedCustomization.id },
        relations: [
          'customizationCategory',
          'customizationCategory.config',
          'product',
          'product.store',
          'addons',
          'addons.customizationCategory',
          'addons.customizationCategory.config',
        ],
      },
    );

    if (!customizationData) {
      return new ResponseDto(false, 'Customization not found', 400);
    }

    const result = DtoFactory.productCustomizationDto(customizationData);

    return new ResponseDto(
      true,
      'Product customization created successfully',
      201,
      result,
    );
  }

  async customizationUpdate(
    id: number,
    customization_id: number,
    updateProductCustomizationDto: UpdateProductCustomizationDto,
    files: Express.Multer.File[],
  ) {
    const { addons, ...restDto } = updateProductCustomizationDto;

    const customization = await this.productCustomizationRepository.findOne({
      where: { id: customization_id },
      relations: [
        'customizationCategory',
        'customizationCategory.config',
        'product',
        'product.store',
        'addons',
        'addons.customizationCategory',
        'addons.customizationCategory.config',
      ],
    });

    if (!customization) {
      return new ResponseDto(false, 'Product customization not found', 404);
    }

    const product = await this.productRepository.findOne({
      where: { id: id },
      relations: ['store'],
    });

    if (!product) {
      throw new ResponseDto(false, 'Product not found', 404);
    }

    let category: CustomizationCategory | null = null;
    if (restDto.customization_category_id) {
      category = await this.customizationCategoryRepository.findOne({
        where: { id: restDto.customization_category_id },
      });

      if (!category) {
        throw new ResponseDto(
          false,
          `Customization category with ID ${restDto.customization_category_id} not found`,
          404,
        );
      }
    }

    const customizationDir = `stores/${product.store.id}/products/${product.id}/customizations`;

    let imagePath: string | undefined = undefined;
    const imageFile = files.find((f) => f.fieldname === 'image');
    if (imageFile) {
      imagePath = await this.uploadFile(imageFile, customizationDir, '');
    }

    const updateData: Partial<ProductCustomization> = {
      id: customization.id,
    };

    if (restDto.name !== undefined) updateData.name = restDto.name;
    if (restDto.description !== undefined)
      updateData.description = restDto.description;
    if (restDto.price !== undefined) updateData.price = restDto.price;
    if (restDto.default !== undefined) updateData.default = restDto.default;

    if (restDto.original_price !== undefined)
      updateData.original_price = restDto.original_price;
    if (restDto.price !== undefined) updateData.price = restDto.price;
    if (restDto.gst_percentage !== undefined)
      updateData.gst_percentage = restDto.gst_percentage;
    if (restDto.stock !== undefined) updateData.stock = restDto.stock;
    if (restDto.is_veg !== undefined) updateData.is_veg = restDto.is_veg;

    if (category) {
      updateData.customizationCategory = category;
    }

    if (imagePath) {
      updateData.image = imagePath;
    }

    await this.productCustomizationRepository.save(updateData);

    if (addons) {
      await this.productCustomizationAddonRepository.delete({
        productCustomization: { id: customization.id },
      });

      if (addons.length > 0) {
        await Promise.all(
          addons.map(async (addon) => {
            const addonCategory =
              await this.customizationCategoryRepository.findOne({
                where: { id: addon.customization_category_id },
              });

            if (!addonCategory) {
              throw new ResponseDto(
                false,
                'Customization category not found',
                404,
              );
            }

            const savedAddon = this.productCustomizationAddonRepository.create({
              productCustomization: customization,
              customizationCategory: addonCategory,
            });

            await this.productCustomizationAddonRepository.save(savedAddon);
          }),
        );
      }
    }

    const updatedCustomization =
      await this.productCustomizationRepository.findOne({
        where: { id: customization_id },
        relations: [
          'customizationCategory',
          'customizationCategory.config',
          'product',
          'product.store',
          'addons',
          'addons.customizationCategory',
          'addons.customizationCategory.config',
        ],
      });

    if (!updatedCustomization) {
      return new ResponseDto(
        false,
        'Failed to fetch updated customization',
        500,
      );
    }

    const result = DtoFactory.productCustomizationDto(updatedCustomization);

    return new ResponseDto(
      true,
      'Product customization updated successfully',
      200,
      result,
    );
  }

  async customizationDelete(id: number, customization_id: number) {
    const product = await this.productRepository.findOne({
      where: { id: id },
    });

    if (!product) {
      return new ResponseDto(false, 'Product not found', 404);
    }

    const customization = await this.productCustomizationRepository.findOne({
      where: { id: customization_id, product: { id: id } },
    });

    if (!customization) {
      return new ResponseDto(false, 'Product customization not found', 404);
    }

    await this.productCustomizationRepository.remove(customization);
    return new ResponseDto(
      true,
      'Product customization deleted successfully',
      200,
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
        'have_customization',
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
          have_customization: convertToBoolean(product.have_customization),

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
}
