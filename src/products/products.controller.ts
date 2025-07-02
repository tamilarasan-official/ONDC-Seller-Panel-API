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

  @Get(':id/customizations')
  customizationList(@Param('id') id: number) {
    return this.productsService.customizationList(+id);
  } 

  @Get(':id/customizations/:customization_id')
  customizationView(@Param('id') id: number, @Param('customization_id') customization_id: number) {
    return this.productsService.customizationView(+id, customization_id);
  } 

  @Post(':id/customizations')
  @UseInterceptors(AnyFilesInterceptor())
  customizationCreate(@Param('id') id: number, @Body() createProductCustomizationDto: CreateProductCustomizationDto, @UploadedFiles() files: Express.Multer.File[]) {
    return this.productsService.customizationCreate(+id, createProductCustomizationDto, files)
  }

  @Patch(':id/customizations/:customization_id')
  @UseInterceptors(AnyFilesInterceptor())
  customizationUpdate(@Param('id') id: number, @Param('customization_id') customization_id: number,  @Body() updateProductCustomizationDto: UpdateProductCustomizationDto, @UploadedFiles() files: Express.Multer.File[]) {
    return this.productsService.customizationUpdate(+id, +customization_id, updateProductCustomizationDto, files)
  }

  @Delete(':id/customizations/:customization_id')
  customizationDelete(@Param('id') id: number, @Param('customization_id') customization_id: number) {
    return this.productsService.customizationDelete(+id, +customization_id);
  }

  @Post('bulk-upload')
  @UseInterceptors(FileInterceptor('file'))
  async bulkUpload(
    @Body() bulkProductUploadDto: BulkProductUploadDto,
    @UploadedFile() file: Express.Multer.File,
  ) {
    return this.productsService.bulkUpload(bulkProductUploadDto, file);
  }

  @Delete(':id/delete-image')
  async deleteImage(@Param('id') id: number) {
    return this.productsService.deleteImage(+id);
  }
}
