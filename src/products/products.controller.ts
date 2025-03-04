import { Controller, Get, Post, Body, Patch, Param, Delete, UseInterceptors, UploadedFiles } from '@nestjs/common';
import { ProductsService } from './products.service';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { AnyFilesInterceptor, FileInterceptor } from '@nestjs/platform-express';
import { UploadService } from 'src/shared/upload.service';

@Controller('products')
export class ProductsController {
  constructor(private readonly productsService: ProductsService) {}

  @Post()
  @UseInterceptors(
      AnyFilesInterceptor({
        storage: new UploadService().getMulterOptions('products/images').storage,
      }),
    )
  create(@Body() createProductDto: CreateProductDto, @UploadedFiles() files: Express.Multer.File[]) {
    const organizedFiles = this.organizeFiles(files);
    return this.productsService.create(createProductDto, organizedFiles);
  }

  @Get()
  findAll() {
    return this.productsService.findAll();
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.productsService.findOne(+id);
  }

  @Patch(':id')
  @UseInterceptors(
    AnyFilesInterceptor({
      storage: new UploadService().getMulterOptions('products/images').storage,
    }),
  )
  update(@Param('id') id: string, @Body() updateProductDto: UpdateProductDto, @UploadedFiles() files: Express.Multer.File[]) {
    const organizedFiles = this.organizeFiles(files);
    return this.productsService.update(+id, updateProductDto, organizedFiles);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.productsService.remove(+id);
  }

  private organizeFiles(files: Express.Multer.File[]): { [fieldname: string]: Express.Multer.File[] } {
    const organizedFiles: { [fieldname: string]: Express.Multer.File[] } = {};

    files.forEach(file => {
      if (!organizedFiles[file.fieldname]) {
        organizedFiles[file.fieldname] = [];
      }
      organizedFiles[file.fieldname].push(file);
    });

    return organizedFiles;
  }
}
