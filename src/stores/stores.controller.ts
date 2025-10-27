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
} from '@nestjs/common';
import { StoresService } from './stores.service';
import { CreateStoreDto, RegisterStoreDto } from './dto/create-store.dto';
import { UpdateStoreDto } from './dto/update-store.dto';
import { AnyFilesInterceptor } from '@nestjs/platform-express';
import { JwtAuthGuard } from 'src/auth/jwt-auth.guard';

@Controller('stores')
export class StoresController {
  constructor(private readonly storesService: StoresService) { }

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
}
