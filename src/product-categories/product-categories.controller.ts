import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  UseInterceptors,
  UploadedFile,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ProductCategoriesService } from './product-categories.service';
import { CreateProductCategoryDto } from './dto/create-product-category.dto';
import { UpdateProductCategoryDto } from './dto/update-product-category.dto';
import { UploadService } from 'src/shared/upload.service';

@Controller('product-categories')
export class ProductCategoriesController {
  constructor(
    private readonly productCategoriesService: ProductCategoriesService,
  ) {}

  @Post()
  @UseInterceptors(
    FileInterceptor('icon', {
      storage: new UploadService().getMulterOptions('icons').storage,
    }),
  )
  async create(
    @UploadedFile() file: Express.Multer.File,
    @Body() createProductCategoryDto: CreateProductCategoryDto,
  ) {
    return this.productCategoriesService.create(createProductCategoryDto, file);
  }

  @Get()
  async findAll() {
    return this.productCategoriesService.findAll();
  }

  @Get(':id')
  async findOne(@Param('id') id: string) {
    return this.productCategoriesService.findOne(+id);
  }

  @Patch(':id')
  @UseInterceptors(
    FileInterceptor('icon', {
      storage: new UploadService().getMulterOptions('icons').storage,
    }),
  )
  async update(
    @Param('id') id: string,
    @Body() updateProductCategoryDto: UpdateProductCategoryDto,
    @UploadedFile() file: Express.Multer.File,
  ) {
    console.log('ss', updateProductCategoryDto, id);
    return this.productCategoriesService.update(+id, updateProductCategoryDto, file);
  }

  @Delete(':id')
  async remove(@Param('id') id: string) {
    return this.productCategoriesService.remove(+id);
  }
}