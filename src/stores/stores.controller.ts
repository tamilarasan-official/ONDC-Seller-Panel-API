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
  constructor(private readonly storesService: StoresService) {}

  @UseGuards(JwtAuthGuard)
  @Post()
  @UseInterceptors(AnyFilesInterceptor())
  create(
    @Body() createStoreDto: CreateStoreDto,
    @UploadedFiles() files: Express.Multer.File[],
    @Req() req,
  ) {
    return this.storesService.create(createStoreDto, files, req.user);
  }

  @Post('registration')
  @UseInterceptors(AnyFilesInterceptor())
  createStore(
    @Body() createStoreDto: RegisterStoreDto,
    @UploadedFiles() files: Express.Multer.File[],
  ) {
    return this.storesService.registration(createStoreDto, files);
  }

  @UseGuards(JwtAuthGuard)
  @Post('list')
  findAll(
    @Body() filter: any,
    @Req() req,
  ) {
    const page = Number(filter?.page) || 1;
    const limit = Number(filter?.limit) || 10;
    const group = filter?.group;
    return this.storesService.findAll(page, limit, filter, group, req.user);
  }

  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.storesService.findOne(id);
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
    return this.storesService.updateStore(id, updateStoreDto, files, req.user);
  }

  @Delete(':id/delete-image')
  async deleteImage(@Param('id') id: number) {
    return this.storesService.deleteImage(id);
  }
}
