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
  constructor(private readonly filtersService: FiltersService) { }

  @UseGuards(JwtAuthGuard)
  @Post()
  applyFilters(@Body() filter: FilterDto, @Req() req) {
    const orgCodeHeader = req.headers['org-code'];
    const orgCode = Array.isArray(orgCodeHeader)
      ? orgCodeHeader[0]
      : orgCodeHeader || '';
    return this.filtersService.applyFilters(filter, req.user, orgCode);
  }

  @UseGuards(JwtAuthGuard)
  @Get()
  getFilters(@Query('entity') entity: string, @Query('store_id') store_id: number,
  @Req() req
  ) {
    const orgCodeHeader = req.headers['org-code'];
    const orgCode = Array.isArray(orgCodeHeader)
      ? orgCodeHeader[0]
      : orgCodeHeader || '';
    return this.filtersService.getFilters(entity, store_id, orgCode);
  }
}
