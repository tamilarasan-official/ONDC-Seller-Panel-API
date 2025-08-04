import { Controller, Get, Post, Body, Patch, Param, Delete, Query, Req, UseGuards } from '@nestjs/common';
import { FiltersService } from './filters.service';
import { JwtAuthGuard } from 'src/auth/jwt-auth.guard';
import { FilterDto } from './dto/create-filter.dto';

@Controller('filters')
export class FiltersController {
  constructor(private readonly filtersService: FiltersService) { }

  @UseGuards(JwtAuthGuard)
  @Post()
  applyFilters(@Body() filter: FilterDto) {
    return this.filtersService.applyFilters(filter);
  }

  @Get()
  getFilters(@Query('entity') entity: string) {
    return this.filtersService.getFilters(entity);
  }
}
