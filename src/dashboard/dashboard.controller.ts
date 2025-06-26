import { Controller, Get, Post, Body, Patch, Param, Delete, Query, ParseIntPipe, UseGuards, Req } from '@nestjs/common';
import { DashboardService } from './dashboard.service';
import { JwtAuthGuard } from 'src/auth/jwt-auth.guard';

@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) { }

  @UseGuards(JwtAuthGuard)
  @Get()
  async getDashboardOverview(
    @Req() req: any,
    @Query('start') start?: string,
    @Query('end') end?: string,
    @Query('groupBy') groupBy: 'day' | 'month' | 'year' = 'day',
  ) {
    return this.dashboardService.getDashboardOverview(req.user, {
      start,
      end,
      groupBy,
    });
  }
}
