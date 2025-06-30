import { Controller, Get, Post, Body, Patch, Param, Delete, UseInterceptors, UploadedFiles, UploadedFile, Query } from '@nestjs/common';
import { ProductsService } from './products.service';
import { CreateProductCustomizationDto, CreateProductDto, UpdateProductCustomizationDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { AnyFilesInterceptor, FileInterceptor } from '@nestjs/platform-express';
import { CreateVariantDto, ProductVariantDto } from './dto/product-variant.dto';
import { BulkProductUploadDto } from './dto/bulk-product.dto';

@Controller('products')
export class ProductsController {
  constructor(private readonly productsService: ProductsService) {}

  @Post()
  @UseInterceptors(AnyFilesInterceptor())
  create(@Body() createProductDto: CreateProductDto, @UploadedFiles() files: Express.Multer.File[]) {
    return this.productsService.create(createProductDto, files);
  }

  @Get()
  findAll(@Query('page') page: number = 1, @Query('limit') limit: number = 10, @Query('store_id') storeId: number) {
    return this.productsService.findAll(page, limit, +storeId);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.productsService.findOne(+id);
  }

  @Patch(':id')
  @UseInterceptors(AnyFilesInterceptor())
  update(@Param('id') id: string, @Body() updateProductDto: UpdateProductDto, @UploadedFiles() files: Express.Multer.File[]) {
    return this.productsService.update(+id, updateProductDto, files);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.productsService.remove(+id);
  }

  @Post(':id/variants')
  @UseInterceptors(AnyFilesInterceptor())
  async variants(
    @Param('id') id: string,
    @Body('variants') variants: CreateVariantDto[],
    @UploadedFiles() files: Express.Multer.File[],
  ) {
    // Map image files to variants
    if (files?.length) {
      variants.forEach((variant, index) => {
        const imageFile = files.find(f => f.fieldname === `variants[${index}][image]`);
        if (imageFile) {
          variant.image = imageFile;
        }
      });
    }
    return this.productsService.variants(+id, variants, files);
  }

  @Post('bulk-upload')
  @UseInterceptors(FileInterceptor('file'))
  async bulkUpload(
    @Body() bulkProductUploadDto: BulkProductUploadDto,
    @UploadedFile() file: Express.Multer.File,
  ) {
    return this.productsService.bulkUpload(bulkProductUploadDto, file);
  }
}
