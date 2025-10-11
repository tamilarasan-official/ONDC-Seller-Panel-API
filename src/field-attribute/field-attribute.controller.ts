import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Put,
  Delete,
  Query,
} from '@nestjs/common';
import { FieldAttributeService } from './field-attribute.service';
import {
  CreateFieldAttributeDto,
  ListFieldAttributeDto,
} from './dto/create-field-attribute.dto';
import { UpdateFieldAttributeDto } from './dto/update-field-attribute.dto';
import { FieldAttribute } from './entities/field-attribute.entity';
import { ResponseDto } from 'src/shared/response.dto';

@Controller('field-attributes')
export class FieldAttributeController {
  constructor(private readonly fieldAttributeService: FieldAttributeService) {}

  @Get(':id')
  async findOne(@Param('id') id: number, @Query('flag') flag: string) {
    return await this.fieldAttributeService.findOne(id, flag);
  }

  @Put()
  async update(@Body() dto: UpdateFieldAttributeDto) {
    return await this.fieldAttributeService.update(dto);
  }

  @Post('list-fields')
  async listFields(@Body() listFieldAttributeDto: ListFieldAttributeDto) {
    return await this.fieldAttributeService.listFields(listFieldAttributeDto);
  }
}
