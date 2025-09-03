import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { FiltersService } from './filters.service';
import { JwtAuthGuard } from 'src/auth/jwt-auth.guard';
import { FilterDto } from './dto/create-filter.dto';

@Controller('filters')
export class FiltersController {
  constructor(private readonly filtersService: FiltersService) {}

  @Post()
  applyFilters(@Body() filter: FilterDto) {
    return this.filtersService.applyFilters(filter);
  }

  @UseGuards(JwtAuthGuard)
  @Get()
  getFilters(@Query('entity') entity: string, @Req() req) {
    return this.filtersService.getFilters(entity, req.user);
  }
}
