import { Controller, Get, Post, Body, Patch, Param, Delete, Query, ParseIntPipe, UseGuards, Req } from '@nestjs/common';
import { DashboardService } from './dashboard.service';
import { CreateDashboardDto } from './dto/create-dashboard.dto';
import { UpdateDashboardDto } from './dto/update-dashboard.dto';
import { JwtAuthGuard } from 'src/auth/jwt-auth.guard';

@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) { }

  @Post()
  create(@Body() createDashboardDto: CreateDashboardDto) {
    return this.dashboardService.create(createDashboardDto);
  }

  @Get()
  getSellersOverviews(
    @Query('page') page: number = 1,
    @Query('limit') limit: number = 10,
    @Query('salesFromDate') salesFromDate?: string,
    @Query('salesToDate') salesToDate?: string,
    @Query('sellersFromDate') sellersFromDate?: string,
    @Query('sellersToDate') sellersToDate?: string,
  ) {
    return this.dashboardService.getSellersOverview(
      page,
      limit,
      salesFromDate ? new Date(salesFromDate) : undefined,
      salesToDate ? new Date(salesToDate) : undefined,
      sellersFromDate ? new Date(sellersFromDate) : undefined,
      sellersToDate ? new Date(sellersToDate) : undefined,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Get('dashboard-overview')
  async getDashboardOverview(
    @Req() req,
    // @Param('id', ParseIntPipe) storeId: number,
    @Query('startDate') startDateStr?: string,
    @Query('endDate') endDateStr?: string,
  ) {
    const startDate = startDateStr ? new Date(startDateStr) : undefined;
    const endDate = endDateStr ? new Date(endDateStr) : undefined;

    return this.dashboardService.getDashboardOverview(req.user, startDate, endDate);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.dashboardService.findOne(+id);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() updateDashboardDto: UpdateDashboardDto) {
    return this.dashboardService.update(+id, updateDashboardDto);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.dashboardService.remove(+id);
  }
}
