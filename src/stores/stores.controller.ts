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
  ValidationPipe,
  UploadedFiles,
  BadRequestException,
} from '@nestjs/common';
import { StoresService } from './stores.service';
import { CreateStoreDto } from './dto/create-store.dto';
import { UpdateStoreDto } from './dto/update-store.dto';
import { FileFieldsInterceptor, FileInterceptor } from '@nestjs/platform-express';
import { UploadService } from 'src/shared/upload.service';
import { ResponseDto } from 'src/shared/response.dto';
import { UpdateStoreKYCDocumentDto } from './dto/update-store-kyc-document.dto';
import { UpdateStoreTimingDto } from './dto/update-store-timing.dto';
import { UpdateStoreConfigDto } from './dto/update-store-config.dto';

@Controller('stores')
export class StoresController {
  constructor(private readonly storesService: StoresService) {}

  @Post()
  @UseInterceptors(
    FileInterceptor('logo', {
      storage: new UploadService().getMulterOptions('store/logo').storage,
    }),
  )
  async create(
    @UploadedFile() file: Express.Multer.File,
    @Body(new ValidationPipe()) createStoreDto: CreateStoreDto,
  ) {
    return this.storesService.create(createStoreDto, file);
  }

  @Get()
  findAll() {
    return this.storesService.findAll();
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.storesService.findOne(+id);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() updateStoreDto: UpdateStoreDto) {
    return this.storesService.update(+id, updateStoreDto);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.storesService.remove(+id);
  }

  @Post(':id/kyc-documents')
  @UseInterceptors(
    FileFieldsInterceptor(
      [
        { name: 'pan_card', maxCount: 1 },
        { name: 'aadhar_card', maxCount: 1 },
        { name: 'cancelled_cheque', maxCount: 1 },
        { name: 'address_proof', maxCount: 1 },
        { name: 'owner_pan_card', maxCount: 1 },
      ],
      new UploadService().getMulterOptions('kyc-documents'),
    ),

  )
  updateKycDocuments(
    @Param('id') id: string,
    @Body() updateStoreKYCDocumentDto: UpdateStoreKYCDocumentDto,
    @UploadedFiles() 
    files: {
      pan_card?: Express.Multer.File[];
      aadhar_card?: Express.Multer.File[];
      cancelled_cheque?: Express.Multer.File[];
      address_proof?: Express.Multer.File[];
      owner_pan_card?: Express.Multer.File[];
    },
  ) {

    const allFiles: Express.Multer.File[] = [];
    Object.values(files).forEach(fileArray => {
      if (fileArray) {
        allFiles.push(...fileArray);
      }
    });
    return this.storesService.updateKycDocument(+id, updateStoreKYCDocumentDto, allFiles);
  }

  @Post(':id/timings')
  updateTimings(
    @Param('id') id: string,
    @Body(new ValidationPipe()) updateStoreTimingDto: UpdateStoreTimingDto
  ) {
    return this.storesService.updateTimings(+id, updateStoreTimingDto);
  }

  @Post(':id/config')
  UpdateConfig(
    @Param('id') id: string,
    @Body(new ValidationPipe()) updateStoreConfigDto: UpdateStoreConfigDto
  ) {
    return this.storesService.updateConfig(+id, updateStoreConfigDto);
  }
}
