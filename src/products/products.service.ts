import { Injectable, NotFoundException } from '@nestjs/common';
import { CreateProductDto } from './dto/create-product.dto';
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
import { mkdirSync, existsSync, writeFileSync } from 'fs';
import { join } from 'path';
import { randomUUID } from 'crypto';
import { promises as fs } from 'fs';
import { ProductManufacturer } from './entities/product-manufacturer.entity';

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
    private readonly productManufacturerRepository: Repository<ProductManufacturer>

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
      variants: undefined
    });
    await this.productRepository.save(product);

    const productDir = `uploads/products/${product.id}`;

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

    if(createProductDto.categorizedDetail?.manufacture_name) {
      const manufacturer = await this.productManufacturerRepository.findOne({
        where: { name: createProductDto.categorizedDetail.manufacture_name },
      });
      if (!manufacturer) {
        const newManufacturer = this.productManufacturerRepository.create({
          name: createProductDto.categorizedDetail.manufacture_name,
          product: product,
        });
        await this.productManufacturerRepository.save(newManufacturer);
      }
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
      for (const aVariant of createProductDto.variants || []) {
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
          (f) => f.fieldname === `variants[${aVariant.variantId}].image`,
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

    // if (createProductDto.inventory?.length) {
    //   for (const inv of createProductDto.inventory) {
    //     const variant = await this.variantRepository.findOne({
    //       where: { id: inv.variantId },
    //     });
    //     if (!variant) {
    //       throw new NotFoundException(
    //         new ResponseDto(
    //           false,
    //           `Variant with ID ${inv.variantId} not found`,
    //           400,
    //           [],
    //         ),
    //       );
    //     }

    //     const productInventory = this.productInventoryRepository.create({
    //       quantity: inv.quantity,
    //       product,
    //       product_inventory: variant,
    //     });
    //     await this.productInventoryRepository.save(productInventory);
    //   }
    // }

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

  async findAll(page: number = 1, limit: number = 10) {
    const [results, total] = await this.productRepository.findAndCount({
      relations: [
        'store',
        'store.category',
        'category',
        'images',
        'tags',
        'variants',
        'inventory',
        'inventory.product_inventory',
        'categorizedDetail',
        'manufacturer',
      ],
      skip: (page - 1) * limit,
      take: limit,
      order: {
        id: 'DESC',
      },
    });

    const transformedResults = results.map((product) => ({
      ...product,
      inventory: product.inventory.map((inv) => ({
        ...inv,
        variant: inv.product_inventory,
      })),
    }));

    return new ResponseDto(
      true,
      'Products retrieved successfully',
      201,
      transformedResults,
    );
  }

  async findOne(id: number) {
    const product = await this.productRepository.findOne({
      where: { id },
      relations: [
        'store',
        'store.category',
        'category',
        'images',
        'tags',
        'variants',
        'inventory',
        'inventory.product_inventory',
        'categorizedDetail',
        'manufacturer',
      ],
    });

    if (!product) {
      throw new NotFoundException(`Product with ID ${id} not found`);
    }

    const transformedProduct = {
      ...product,
      inventory: product.inventory.map((inv) => ({
        ...inv,
        variant: inv.product_inventory,
      })),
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
        'images',
        'tags',
        'variants',
        'inventory',
        'categorizedDetail',
      ],
    });

    if (!product) {
      throw new NotFoundException(
        new ResponseDto(false, `Product with ID ${id} not found`, 404),
      );
    }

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

    Object.assign(product, updateProductDto);
    await this.productRepository.save(product);

    // update images
    if (files['images']) {
      await this.productImageRepository.delete({ product: { id } });
      const newImages = files['images'].map((file) =>
        this.productImageRepository.create({
          image: file.filename,
          product: product,
        }),
      );
      await this.productImageRepository.save(newImages);
    }

    // update tags
    if (updateProductDto.tags) {
      await this.productTagRepository.delete({ product: { id } });
      const newTags = updateProductDto.tags.map((tag) =>
        this.productTagRepository.create({
          name: tag,
          product: product,
        }),
      );
      await this.productTagRepository.save(newTags);
    }

    // update variants
    if (updateProductDto.variants) {
      await this.productVariantRepository.delete({ product: { id } });
      for (const [index, aVariant] of updateProductDto.variants.entries()) {
        const variant = await this.variantRepository.findOne({
          where: { id: aVariant.variantId },
        });
        if (!variant) {
          throw new NotFoundException(
            `Variant with ID ${aVariant.variantId} not found`,
          );
        }
        const productVariant = this.productVariantRepository.create({
          barcode: aVariant.barcode,
          price: aVariant.price,
          sale_price: aVariant.sale_price,
          image: files[`variantImages_${index}`]
            ? files[`variantImages_${index}`][0].filename
            : null,
          product: product,
          product_variant: variant,
        });
        await this.productVariantRepository.save(productVariant);
      }

      const updatedProduct = await this.findOne(id);
      return new ResponseDto(
        true,
        'Product updated successfully',
        200,
        updatedProduct,
      );
    }

    // Update inventory
    if (updateProductDto.inventory) {
      await this.productInventoryRepository.delete({ product: { id } });
      for (const inv of updateProductDto.inventory) {
        const variant = await this.variantRepository.findOne({
          where: { id: inv.variantId },
        });
        if (!variant) {
          throw new NotFoundException(
            `Variant with ID ${inv.variantId} not found`,
          );
        }
        const productInventory = this.productInventoryRepository.create({
          quantity: inv.quantity,
          product: product,
          product_inventory: variant,
        });
        await this.productInventoryRepository.save(productInventory);
      }
    }

    // Update categorized details
    if (updateProductDto.categorizedDetail) {
      await this.productCategorizedDetailRepository.delete({ product: { id } });
      const newCategorizedDetail =
        this.productCategorizedDetailRepository.create({
          ...updateProductDto.categorizedDetail,
          product: product,
        });
      await this.productCategorizedDetailRepository.save(newCategorizedDetail);
    }
  }

  async remove(id: number) {
    const product = await this.productRepository.findOne({ where: { id } });
    if (!product) {
      throw new NotFoundException(`Product with ID ${id} not found`);
    }
    await this.productRepository.remove(product);
    return new ResponseDto(true, 'Product deleted successfully', 200, []);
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
    const uploadPath = join(baseDir, subDir);
    await fs.mkdir(uploadPath, { recursive: true });

    const fileExtension = file.originalname.split('.').pop();
    const fileName = `${Date.now()}-${randomUUID()}.${fileExtension}`;
    const filePath = join(uploadPath, fileName);

    await fs.writeFile(filePath, file.buffer);
    return `${baseDir}/${subDir}/${fileName}`;
  }
}
