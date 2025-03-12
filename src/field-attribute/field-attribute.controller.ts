import { Controller, Get, Post, Body, Param, Put, Delete } from '@nestjs/common';
import { FieldAttributeService } from './field-attribute.service';
import { CreateFieldAttributeDto } from './dto/create-field-attribute.dto';
import { UpdateFieldAttributeDto } from './dto/update-field-attribute.dto';
import { FieldAttribute } from './entities/field-attribute.entity';
import { ResponseDto } from 'src/shared/response.dto';

@Controller('field-attributes')
export class FieldAttributeController {
  constructor(private readonly fieldAttributeService: FieldAttributeService) {}

  @Post()
  async create(@Body() dto: CreateFieldAttributeDto): Promise<ResponseDto<FieldAttribute>> {
    return await this.fieldAttributeService.create(dto);
  }

  @Get()
  async findAll(): Promise<ResponseDto<FieldAttribute[]>> {
    return await this.fieldAttributeService.findAll();
  }

  @Get(':id')
  async findOne(@Param('id') id: number): Promise<ResponseDto< typeof FieldAttribute>> {
    return await this.fieldAttributeService.findOne(id);
  }

  @Put(':id')
  async update(@Param('id') id: number, @Body() dto: UpdateFieldAttributeDto): Promise<ResponseDto<void>> {
    return await this.fieldAttributeService.update(id, dto);
  }

  @Delete(':id')
  async remove(@Param('id') id: number): Promise<ResponseDto<void>> {
   return await this.fieldAttributeService.remove(id);
  }
}
