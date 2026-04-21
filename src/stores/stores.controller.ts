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
  ParseIntPipe,
  Query,
  UseGuards,
  Req,
  BadRequestException,
} from '@nestjs/common';
import { StoresService } from './stores.service';
import { BulkDeleteStoreImagesDto, CreateStoreDto, RegisterStoreDto } from './dto/create-store.dto';
import { UpdateStoreDto } from './dto/update-store.dto';
import { AnyFilesInterceptor } from '@nestjs/platform-express';
import { JwtAuthGuard } from 'src/auth/jwt-auth.guard';
import { SettlementsService } from 'src/settlements/settlements.service';
import { CreateStoreSettlementDto } from 'src/settlements/dto/create-settlement.dto';
import { GetZoneBasedStoresDto } from './dto/public-store-list.dto';
import { StoreStateService } from './store-state.service';
import { Request } from 'express';
import { ResponseDto } from 'src/shared/response.dto';

@Controller('stores')
export class StoresController {
  constructor(
    private readonly storesService: StoresService,
    private readonly settlementsService: SettlementsService,
    private readonly storeStateService: StoreStateService,
  ) { }

  @UseGuards(JwtAuthGuard)
  @Post()
  @UseInterceptors(AnyFilesInterceptor())
  create(
    @Body() createStoreDto: CreateStoreDto,
    @UploadedFiles() files: Express.Multer.File[],
    @Req() req,
  ) {
    const orgCode = req.headers['org-code'] || '';
    return this.storesService.create(createStoreDto, files, req.user,orgCode);
  }

  @Get('owner-phone-numbers')
  async getStoreOwnerPhoneNumbersList(){
    return this.storesService.getOwnerPhoneNumbersList();
  }

  @Post('registration')
  @UseInterceptors(AnyFilesInterceptor())
  createStore(
    @Body() createStoreDto: RegisterStoreDto,
    @UploadedFiles() files: Express.Multer.File[],
    @Req() req,
  ) {
    const orgCode = req.headers['org-code'] || '';
    return this.storesService.registration(createStoreDto, files, orgCode);
  }

  @UseGuards(JwtAuthGuard)
  @Get()
  findAll(
    @Query('page') page: number = 1,
    @Query('limit') limit: number = 10,
    @Query() filters,
    @Query('group') group,
    @Req() req,
  ) {
    const orgCode = req.headers['org-code'] || '';
    return this.storesService.findAll(page, limit, filters, group, req.user, orgCode);
  }

  @UseGuards(JwtAuthGuard)
  @Get('status-override-logs')
  async getOverrideLogs(
    @Query('page') page: string = '1',
    @Query('limit') limit: string = '20',
    @Query('store_id') storeId?: string,
    @Req() req?: Request,
  ) {
    const pageNum = Number(page) || 1;
    const limitNum = Number(limit) || 20;
    const storeIdNum = storeId ? Number(storeId) : undefined;
    if (storeId && Number.isNaN(storeIdNum)) {
      throw new BadRequestException('Invalid store_id');
    }
    const orgCode = (req as any)?.headers?.['org-code'] || undefined;
    const result = await this.storeStateService.getOverrideLogs(
      pageNum,
      limitNum,
      storeIdNum,
      orgCode,
    );
    return new ResponseDto(
      true,
      'Store override logs retrieved successfully',
      200,
      result,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Get(':id/settlements')
  getStoreSettlements(
    @Param('id', ParseIntPipe) id: number,
    @Query('status') status?: string,
    @Query('page') page: number = 1,
    @Query('limit') limit: number = 10,
    @Query('include_voided') include_voided?: string
  ) {
    const includeVoided = include_voided === 'true' || include_voided === '1';
    return this.settlementsService.getStoreSettlements(id, status, page, limit, includeVoided);
  }

  @UseGuards(JwtAuthGuard)
  @Post(':id/settlements')
  createStoreSettlement(
    @Param('id', ParseIntPipe) id: number,
    @Body() createStoreSettlementDto: CreateStoreSettlementDto,
    @Req() req,
  ) {
    // Ensure the storeId in the body matches the URL parameter
    const payload = {
      ...createStoreSettlementDto,
      storeId: id,
    };
    return this.settlementsService.storeSettlementCreate(payload, req.user);
  }

  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number, @Req() req) {
    const orgCode = req.headers['org-code'] || '';
    return this.storesService.findOne(id, orgCode);
  }

  @UseGuards(JwtAuthGuard)
  @Patch(':id')
  @UseInterceptors(AnyFilesInterceptor())
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() updateStoreDto: UpdateStoreDto,
    @UploadedFiles() files: Express.Multer.File[],
    @Req() req,
  ) {
    const orgCode = req.headers['org-code'] || '';
    return this.storesService.updateStore(id, updateStoreDto, files, req.user, orgCode);
  }

  @Delete(':id/delete-image/:type')
  async deleteImage(@Param('id') id: number, @Param('type') type: string, @Req() req) {
    const orgCode = req.headers['org-code'] || '';
    return this.storesService.deleteImage(id, type, orgCode);
  }

  /**
   * Bulk delete arbitrary image URLs from S3 bucket.
   * Expects an array of absolute image URLs in the request body.
   *
   * Example body:
   * {
   *   "image_urls": [
   *     "https://in-maa-1.linodeobjects.com/sqc-bucket/staging/stores/12/products/2348/images/....jpeg",
   *     "https://in-maa-1.linodeobjects.com/sqc-bucket/preprod/stores/11/products/999/images/....jpg"
   *   ]
   * }
   */
  @UseGuards(JwtAuthGuard)
  @Post('bulk-delete-images')
  async bulkDeleteImages(
    @Body() body: BulkDeleteStoreImagesDto,
  ) {
    return this.storesService.bulkDeleteImages(body.image_urls);
  }

  @Post('zone-based')
  getZoneBasedStores(@Body() getZoneBasedStoresDto: GetZoneBasedStoresDto) {
    const {
      zones,
      zone_ids,
      org,
      sort_by = 'distance',
      status,
      food_type,
      buyer_app_enabled,
      max_distance,
      min_distance,
    } = getZoneBasedStoresDto;

    return this.storesService.getZoneBasedStores(
      zones,
      org || 'tazty',
      zone_ids,
      sort_by,
      status,
      food_type,
      buyer_app_enabled,
      max_distance,
      min_distance,
    );
  }
}
