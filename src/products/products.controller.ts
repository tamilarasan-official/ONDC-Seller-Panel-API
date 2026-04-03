import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  UseInterceptors,
  UploadedFiles,
  UploadedFile,
  Query,
  UseGuards,
  Req,
  Res,
  StreamableFile,
  Header,
} from '@nestjs/common';
import { ProductsService } from './products.service';
import {
  CreateProductAddonDto,
  CreateProductDto,
} from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { AnyFilesInterceptor, FileInterceptor } from '@nestjs/platform-express';
import { CreateVariantDto, ProductVariantDto } from './dto/product-variant.dto';
import { BulkProductUploadDto } from './dto/bulk-product.dto';
import { PredefineProductDto } from './dto/predefine-product.dto';
import { CreateMenuDto, MenuListDto, UpdateMenuDto } from './dto/menu.dto';
import { JwtAuthGuard } from 'src/auth/jwt-auth.guard';
import { ApiConsumes } from '@nestjs/swagger';
import { Response } from 'express';
import { UpdateCatalogTaxPolicyDto } from 'src/catalog-tax-policy/dto/update-catalog-tax-policy.dto';

@Controller('products')
export class ProductsController {
  constructor(private readonly productsService: ProductsService) { }

  @UseGuards(JwtAuthGuard)
  @Post()
  @UseInterceptors(AnyFilesInterceptor())
  create(
    @Body() createProductDto: CreateProductDto,
    @UploadedFiles() files: Express.Multer.File[],
    @Req() req,
  ) {
    return this.productsService.create(createProductDto, files, req.user);
  }

  @UseGuards(JwtAuthGuard)
  @Get()
  findAll(
    @Query('page') page: number = 1,
    @Query('limit') limit: number = 10,
    @Query('type') type: string = 'bill',
    @Query('store_id') store_id: number,
    @Query('group') group: string,
    @Query() filters?,
  ) {
    return this.productsService.findAll(
      page,
      limit,
      filters,
      group,
      store_id,
      type,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Get('catalog-tax-policy')
  getCatalogTaxPolicy() {
    return this.productsService.getCatalogTaxPolicy();
  }

  @UseGuards(JwtAuthGuard)
  @Patch('catalog-tax-policy')
  updateCatalogTaxPolicy(@Body() dto: UpdateCatalogTaxPolicyDto) {
    return this.productsService.updateCatalogTaxPolicy(dto);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.productsService.findOne(+id);
  }

  @UseGuards(JwtAuthGuard)
  @Patch(':id')
  @UseInterceptors(AnyFilesInterceptor())
  update(
    @Param('id') id: string,
    @Body() updateProductDto: UpdateProductDto,
    @UploadedFiles() files: Express.Multer.File[],
    @Req() req,
  ) {
    return this.productsService.update(+id, updateProductDto, files, req.user);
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
    if (files?.length) {
      variants.forEach((variant, index) => {
        const imageFile = files.find(
          (f) => f.fieldname === `variants[${index}][image]`,
        );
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

  @Post(':id/addons')
  async addons(
    @Param('id') id: string,
    @Body() createProductAddonDto: CreateProductAddonDto,
  ) {
    return this.productsService.addons(+id, createProductAddonDto);
  }

  @Delete(':id/addons/:addon_id')
  async deleteAddon(
    @Param('id') id: string,
    @Param('addon_id') addonId: string,
  ) {
    return this.productsService.deleteAddon(+id, +addonId);
  }

  @Delete(':id/delete-image')
  async deleteImage(@Param('id') id: number) {
    return this.productsService.deleteImage(+id);
  }

  @Post(':storeid/predefine-product-upload')
  async productUpload(
    @Param('storeid') storeId: number,
    @Body() data: PredefineProductDto[],
  ) {
    return this.productsService.productUpload(storeId, data);
  }

  @Post('menu')
  @UseInterceptors(AnyFilesInterceptor())
  async createMenu(
    @Body() createMenuDto: CreateMenuDto,
    @UploadedFiles() files: Express.Multer.File[],
  ) {
    return this.productsService.createMenu(createMenuDto, files);
  }

  @Post('menu/list')
  async menuList(@Body() menuListDto: MenuListDto) {
    return this.productsService.menuList(menuListDto);
  }

  @Patch('menu/:id')
  @UseInterceptors(AnyFilesInterceptor())
  async updateMenu(
    @Param('id') id: string,
    @Body() updateMenuDto: UpdateMenuDto,
    @UploadedFiles() files: Express.Multer.File[],
  ) {
    return this.productsService.updateMenu(+id, updateMenuDto, files);
  }

  @Post('bulk-upload/fandb')
  @UseInterceptors(FileInterceptor('file'))
  @ApiConsumes('multipart/form-data')
  async fandbBulkUpload(
    @UploadedFile() file: Express.Multer.File,
    @Body('store_id') store_id: number,
    @Req() req,
    @Res({ passthrough: true }) res: Response,
  ) {
    const orgCode = req.headers['org-code'] || '';
   
    try {
      const result = await this.productsService.fAndbBulkUpload(file, store_id, orgCode);
      
      // If result is StreamableFile (error Excel), set status code to 400 and return it
      if (result instanceof StreamableFile) {
        res.status(400);
        return result;
      }
      
      // Otherwise, return JSON response (success case)
      return result;
    } catch (error: any) {
      // Handle exceptions (for backward compatibility when error_file_require is false)
      if (error.response) {
        const statusCode = typeof error.status === 'number' ? error.status : 400;
        res.status(statusCode);
        return error.response;
      }
      throw error;
    }
  }

  @Get(':storeId/export')
  @Header(
    'Content-Type',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  )
  async exportProducts(
    @Param('storeId') storeId: number,
  ) {
    return this.productsService.exportProductsToExcel(storeId);
  }
}
