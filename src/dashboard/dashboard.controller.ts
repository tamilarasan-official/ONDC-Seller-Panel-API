import { Controller, Get, Post, Body, Patch, Param, Delete, Query, ParseIntPipe, UseGuards, Req } from '@nestjs/common';
import { DashboardService } from './dashboard.service';
import { JwtAuthGuard } from 'src/auth/jwt-auth.guard';
import { DashboardOverviewDto } from './dto/create-dashboard.dto';

@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) { }

  @UseGuards(JwtAuthGuard)
  @Get()
  async getDashboardOverview(
    @Req() req: any,
    @Query() query: DashboardOverviewDto,
  ) {
    return this.dashboardService.getDashboardOverview(req.user, query);
  }
}
