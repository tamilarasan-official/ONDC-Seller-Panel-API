import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  Query,
  ParseIntPipe,
  UseGuards,
  Req,
} from '@nestjs/common';
import { DashboardService } from './dashboard.service';
import { JwtAuthGuard } from 'src/auth/jwt-auth.guard';
import { CreateDashboardDto } from './dto/create-dashboard.dto';

@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) { }

  @UseGuards(JwtAuthGuard)
  @Post()
  async getDashboardOverview(
    @Req() req: any,
    @Body() body: CreateDashboardDto,
  ) {
    const orgCode = req.headers['org-code'] || '';
    return this.dashboardService.getDashboardOverview(req.user, body, orgCode);
  }

  @Get('overview')
  async getOrderDashboardStats(
    @Query('store_id', ParseIntPipe) store_id: number,
    @Query('from_date') from_date?: string,
    @Query('to_date') to_date?: string,
    @Query('group_by') group_by: 'day' | 'week' | 'month' | 'time' = 'day',
  ) {
    let from: Date | undefined;
    let to: Date | undefined;

    if (from_date && to_date) {
      from = new Date(from_date);
      to = new Date(to_date);
    }

    return this.dashboardService.getOrderDashboardStats(store_id, from, to, group_by);
  }
}
