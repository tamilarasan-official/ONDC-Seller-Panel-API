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
  Query,
  Put,
  BadRequestException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ProductCategoriesService } from './product-categories.service';
import { CreateProductCategoryDto } from './dto/create-product-category.dto';
import { UpdateProductCategoryDto } from './dto/update-product-category.dto';
import { UpdateSequenceDto } from './dto/update-sequence.dto';
import { UploadService } from 'src/shared/upload.service';

@Controller('product-categories')
export class ProductCategoriesController {
  constructor(
    private readonly productCategoriesService: ProductCategoriesService,
  ) {}

  @Post()
  @UseInterceptors(FileInterceptor('icon'))
  async create(
    @UploadedFile() file: Express.Multer.File,
    @Body() createProductCategoryDto: CreateProductCategoryDto,
  ) {
    return this.productCategoriesService.create(createProductCategoryDto, file);
  }

  @Get()
  async findAll(@Query('store_id') storeId?: number) {
    return this.productCategoriesService.findAll(storeId);
  }

  @Get(':id')
  async findOne(@Param('id') id: string) {
    return this.productCategoriesService.findOne(+id);
  }

  @Patch(':id')
  @UseInterceptors(FileInterceptor('icon'))
  async update(
    @Param('id') id: string,
    @Body() updateProductCategoryDto: UpdateProductCategoryDto,
    @UploadedFile() file: Express.Multer.File,
  ) {
    return this.productCategoriesService.update(
      +id,
      updateProductCategoryDto,
      file,
    );
  }

  @Delete(':id')
  async remove(@Param('id') id: string) {
    return this.productCategoriesService.remove(+id);
  }

  @Delete(':id/delete-icon')
  async deleteIcon(@Param('id') id: string) {
    return this.productCategoriesService.deleteIcon(+id);
  }

  @Put('sequence')
  async updateSequence(@Body() updateSequenceDto: UpdateSequenceDto) {
    return this.productCategoriesService.updateSequence(updateSequenceDto.items);
  }

  @Post('normalize-sequence')
  async normalizeSequence(@Query('store_id') storeId: string | number) {
    if (!storeId) {
      throw new BadRequestException(
        'store_id query parameter is required',
      );
    }
    const storeIdNum = typeof storeId === 'string' ? parseInt(storeId, 10) : storeId;
    if (isNaN(storeIdNum)) {
      throw new BadRequestException(
        'store_id must be a valid number',
      );
    }
    return this.productCategoriesService.normalizeSequence(storeIdNum);
  }
}
