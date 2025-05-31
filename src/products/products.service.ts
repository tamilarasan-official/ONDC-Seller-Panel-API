import { Injectable, NotFoundException } from '@nestjs/common';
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

@Injectable()
export class ProductsService {
  constructor(
    @InjectRepository(Product)
    private productRepository: Repository<Product>,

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

    private readonly uploadService: UploadService,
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

    const product = this.productRepository.create({
      ...createProductDto,
      store: { id: store.id } as DeepPartial<Store>,
      category: { id: category.id } as DeepPartial<ProductCategory>,
      images: undefined,
      tags: undefined,
      manufacturer: undefined,
      inventory: undefined,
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

    const savedProduct = await this.findOne(product.id);
    return new ResponseDto(
      true,
      'Product created successfully',
      201,
      savedProduct,
    );
  }

  async findAll(page: number = 1, limit: number = 10, storeId?: number) {
    const [results, total] = await this.productRepository.findAndCount({
      where: storeId ? { store: { id: storeId } } : {},
      relations: ['category'],
      skip: (page - 1) * limit,
      take: limit,
      order: {
        id: 'DESC',
      },
    });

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
      .leftJoinAndSelect('product.category', 'product_category')
      .leftJoinAndSelect('product.images', 'images')
      .leftJoinAndSelect('product.tags', 'tags')
      .leftJoinAndSelect('product.variants', 'variants')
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

    const { category_id, store_id, thumbnail_image, ...shallowProductFields } =
      updateProductDto;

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

    const savedProduct = await this.productRepository.findOne({
      where: { id: product.id },
      relations: [
        'store',
        'store.category',
        'category',
        'images',
        'tags',
        'manufacturer',
      ],
    });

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
          Object.assign(variant, {
            price: variantDto.price,
            original_price: variantDto.original_price,
            stock_quantity: variantDto.stock_quantity,
            barcode: variantDto.barcode,
          });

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
            price: variantDto.price,
            original_price: variantDto.original_price,
            stock_quantity: variantDto.stock_quantity,
            barcode: variantDto.barcode,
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

    Object.assign(customization, {
      ...restDto,
      customizationCategory: category,
      ...(imagePath ? { image: imagePath } : null),
    });

    await this.productCustomizationRepository.save(customization);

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

    return new ResponseDto(
      true,
      'Product customization updated successfully',
      200,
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
}
