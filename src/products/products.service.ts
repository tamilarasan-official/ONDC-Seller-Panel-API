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
import { ProductCategorizedDetail } from './entities/product-categorized-detail.entity';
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

    @InjectRepository(ProductCategorizedDetail)
    private productCategorizedDetailRepository: Repository<ProductCategorizedDetail>,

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

    private readonly uploadService: UploadService,
  ) {}

  async create(
    createProductDto: CreateProductDto,
    files: Express.Multer.File[],
  ) {
    const store = await this.storeRepository.findOne({
      where: { id: createProductDto.storeId },
    });
    if (!store) {
      throw new NotFoundException(
        new ResponseDto(
          false,
          `Store ID ${createProductDto.storeId} does not exist`,
          400,
        ),
      );
    }

    const category = await this.productCategoryRepository.findOne({
      where: { id: createProductDto.categoryId },
    });
    if (!category) {
      throw new NotFoundException(
        new ResponseDto(
          false,
          `Category ID ${createProductDto.categoryId} does not exist`,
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
      variants: undefined,
      manufacturer: undefined,
      inventory: undefined,
      categorizedDetail: undefined,
    });
    await this.productRepository.save(product);

    const productDir = `stores/${createProductDto.storeId}/products/${product.id}`;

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

    const metaImageFile = files.find((f) => f.fieldname === 'meta_image');
    if (metaImageFile) {
      product.meta_image = await this.uploadFile(
        metaImageFile,
        productDir,
        'meta_image',
      );
    }
    await this.productRepository.save(product);

    if (createProductDto.categorizedDetail.manufacture_name) {
      const newManufacturer = this.productManufacturerRepository.create({
        name: createProductDto.categorizedDetail.manufacture_name,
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

    if (createProductDto.variants) {
      for (const [index, aVariant] of createProductDto.variants.entries() ||
        []) {
        const variant = await this.variantRepository.findOne({
          where: { id: aVariant.variantId },
        });
        if (!variant) {
          throw new NotFoundException(
            new ResponseDto(
              false,
              `Variant with ID ${aVariant.variantId} not found`,
              400,
              [],
            ),
          );
        }

        const variantFile = files.find(
          (f) => f.fieldname === `variants[${index}][image]`,
        );
        const variantImagePath = variantFile
          ? await this.uploadFile(variantFile, productDir, 'variants')
          : null;

        const productVariant = this.productVariantRepository.create({
          ...aVariant,
          product,
          product_variant: variant,
          image: variantImagePath,
        });
        await this.productVariantRepository.save(productVariant);
      }
    }

    if (createProductDto.stock_quantity) {
      const productInventory = this.productInventoryRepository.create({
        quantity: createProductDto.stock_quantity,
        product,
      });
      await this.productInventoryRepository.save(productInventory);
    }

    if (createProductDto.categorizedDetail) {
      const backImageFile = files.find(
        (f) => f.fieldname === 'categorizedDetail[back_image]',
      );
      if (backImageFile) {
        createProductDto.categorizedDetail.back_image = await this.uploadFile(
          backImageFile,
          productDir,
          'categorizedImages',
        );
      }

      const categorizedDetail = this.productCategorizedDetailRepository.create({
        ...createProductDto.categorizedDetail,
        product,
      });
      await this.productCategorizedDetailRepository.save(categorizedDetail);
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
    const product = await this.productRepository.findOne({
      where: { id },
      relations: [
        'store',
        'store.category',
        'store.deliveryType',
        'category',
        'images',
        'tags',
        'variants',
        'variants.product_variant',
        'variants.product_variant.attribute',
        'inventory',
        'inventory.product_inventory',
        'categorizedDetail',
        'manufacturer',
      ],
    });

    if (!product) {
      throw new NotFoundException(`Product with ID ${id} not found`);
    }

    if (product.variants.length) {
      (product as any).is_variant = true;
    }

    const attributeIds = [
      ...new Set(
        product.variants
          .map((variant) => variant.product_variant?.attribute?.id)
          .filter((id) => id !== undefined),
      ),
    ];

    const transformedProduct = {
      ...product,
      inventory: product.inventory.map((inv) => ({
        ...inv,
        variant: inv.product_inventory,
      })),
      selected_attributes: attributeIds,
    };

    return new ResponseDto(
      true,
      'Product retrieved successfully',
      200,
      transformedProduct,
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
        'variants',
        'variants.product_variant',
        'variants.product_variant.attribute',
        'inventory',
        'categorizedDetail',
        'manufacturer',
      ],
    });

    if (!product) {
      throw new NotFoundException(
        new ResponseDto(false, `Product with ID ${id} not found`, 404),
      );
    }

    // Handle store update if provided
    if (updateProductDto.storeId) {
      const store = await this.storeRepository.findOne({
        where: { id: updateProductDto.storeId },
      });
      if (!store) {
        throw new NotFoundException(
          new ResponseDto(
            false,
            `Store with ID ${updateProductDto.storeId} not found`,
            404,
          ),
        );
      }
      product.store = store;
    }

    // Handle category update if provided
    if (updateProductDto.categoryId) {
      const category = await this.productCategoryRepository.findOne({
        where: { id: updateProductDto.categoryId },
      });
      if (!category) {
        throw new NotFoundException(
          new ResponseDto(
            false,
            `Category with ID ${updateProductDto.categoryId} not found`,
            404,
          ),
        );
      }
      product.category = category;
    }

    const productDir = `stores/${product.store.id}/products/${product.id}`;

    // Handle thumbnail image update if provided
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

    // Handle meta image update if provided
    const metaImageFile = files.find((f) => f.fieldname === 'meta_image');
    if (metaImageFile) {
      product.meta_image = await this.uploadFile(
        metaImageFile,
        productDir,
        'meta_image',
      );
    }

    const {
      categoryId,
      storeId,
      tags,
      variants,
      meta_image,
      thumbnail_image,
      categorizedDetail,
      ...shallowProductFields
    } = updateProductDto;

    Object.assign(product, shallowProductFields);

    // update product details
    await this.productRepository.save(product);

    // Handle stock quantity update if provided
    if (updateProductDto.stock_quantity) {
      const newInventory = this.productInventoryRepository.create({
        quantity: updateProductDto.stock_quantity,
        product,
      });
      await this.productInventoryRepository.save(newInventory);
    }

    // Handle Image update if provided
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

    if (updateProductDto.categorizedDetail?.manufacture_name) {
      if (product.manufacturer) {
        product.manufacturer.name =
          updateProductDto.categorizedDetail.manufacture_name;
        await this.productManufacturerRepository.save(product.manufacturer);
      } else {
        const newManufacturer = this.productManufacturerRepository.create({
          name: updateProductDto.categorizedDetail.manufacture_name,
          product: product,
        });
        product.manufacturer =
          await this.productManufacturerRepository.save(newManufacturer);
      }
    }

    // Handle Tags update if provided
    if (updateProductDto.tags?.length) {
      await this.productTagRepository.delete({ product: { id: product.id } });

      const productTags = updateProductDto.tags.map((tag) =>
        this.productTagRepository.create({ name: tag, product }),
      );
      await this.productTagRepository.save(productTags);
    }

    // Handle Variants update if provided
    if (updateProductDto.variants) {
      const existingVariants = await this.productVariantRepository.find({
        where: { product: { id: product.id } },
      });

      const incomingVariantIds = updateProductDto.variants
        .filter((v) => v.id)
        .map((v) => v.id);

      const variantsToDelete = existingVariants.filter(
        (existing) => !incomingVariantIds.includes(existing.id),
      );
      if (variantsToDelete.length) {
        await this.productVariantRepository.remove(variantsToDelete);
      }

      for (const [index, aVariant] of updateProductDto.variants.entries()) {
        const variant = await this.variantRepository.findOne({
          where: { id: aVariant.variantId },
        });
        if (!variant) {
          throw new NotFoundException(
            new ResponseDto(
              false,
              `Variant ID ${aVariant.variantId} not found`,
              400,
            ),
          );
        }

        const variantFile = files.find(
          (f) => f.fieldname === `variants[${index}][image]`,
        );

        const variantImagePath = variantFile
          ? await this.uploadFile(variantFile, productDir, 'variants')
          : undefined;

        if (aVariant.id) {
          const existing = await this.productVariantRepository.findOne({
            where: { id: aVariant.id },
          });

          if (existing) {
            Object.assign(existing, {
              ...aVariant,
              image: variantImagePath ?? existing.image,
              product,
              product_variant: variant,
            });
            await this.productVariantRepository.save(existing);
          }
        } else {
          const newVariant = this.productVariantRepository.create({
            ...aVariant,
            product,
            product_variant: variant,
            image: variantImagePath,
          });
          await this.productVariantRepository.save(newVariant);
        }
      }
    }

    // Handle Categorized Detail update if provided
    if (updateProductDto.categorizedDetail) {
      const backImageFile = files.find(
        (f) => f.fieldname === 'categorizedDetail[back_image]',
      );
      if (backImageFile) {
        updateProductDto.categorizedDetail.back_image = await this.uploadFile(
          backImageFile,
          productDir,
          'categorizedImages',
        );
      }

      const existingDetail =
        await this.productCategorizedDetailRepository.findOne({
          where: { product: { id: product.id } },
        });

      if (existingDetail) {
        Object.assign(existingDetail, updateProductDto.categorizedDetail);
        await this.productCategorizedDetailRepository.save(existingDetail);
      }
    }

    const savedProduct = await await this.productRepository.findOne({
      where: { id: product.id },
      relations: [
        'store',
        'store.category',
        'category',
        'images',
        'tags',
        'variants',
        'variants.product_variant',
        'variants.product_variant.attribute',
        'inventory',
        'inventory.product_inventory',
        'categorizedDetail',
        'manufacturer',
      ],
    });

    if (savedProduct?.variants?.length) {
      (savedProduct as any).is_variant = true;
    }

    const attributeIds = savedProduct
      ? [
          ...new Set(
            savedProduct.variants
              .map((variant) => variant.product_variant?.attribute?.id)
              .filter((id) => id !== undefined),
          ),
        ]
      : [];

    const transformedProduct = {
      ...savedProduct,
      selected_attributes: attributeIds,
    };

    return new ResponseDto(
      true,
      'Product updated successfully',
      200,
      transformedProduct,
    );
  }

  async remove(id: number) {
    const product = await this.productRepository.findOne({ where: { id } });
    if (!product) {
      throw new NotFoundException(`Product with ID ${id} not found`);
    }
    await this.productRepository.remove(product);
    return new ResponseDto(true, 'Product deleted successfully', 200, []);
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
        'addons.customizationCategory.config'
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
        'addons.customizationCategory.config'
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
          'addons.customizationCategory.config'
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
        'addons.customizationCategory.config'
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
      200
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
