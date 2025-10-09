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
  BadRequestException,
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
    // Validate group_by parameter to prevent SQL injection
    const allowedGroupBy = ['day', 'week', 'month', 'time'];
    if (!allowedGroupBy.includes(group_by)) {
      throw new BadRequestException('Invalid group_by parameter. Allowed values: day, week, month, time');
    }

    let from: Date | undefined;
    let to: Date | undefined;

    // Validate and parse date parameters
    if (from_date) {
      from = new Date(from_date);
      if (isNaN(from.getTime())) {
        throw new BadRequestException('Invalid from_date format. Use ISO 8601 format (YYYY-MM-DD or YYYY-MM-DDTHH:mm:ss.sssZ)');
      }
    }

    if (to_date) {
      to = new Date(to_date);
      if (isNaN(to.getTime())) {
        throw new BadRequestException('Invalid to_date format. Use ISO 8601 format (YYYY-MM-DD or YYYY-MM-DDTHH:mm:ss.sssZ)');
      }
    }

    // Validate date range logic
    if (from && to && from > to) {
      throw new BadRequestException('from_date cannot be later than to_date');
    }

    // Validate that both dates are provided together for meaningful filtering
    if ((from_date && !to_date) || (!from_date && to_date)) {
      throw new BadRequestException('Both from_date and to_date must be provided together');
    }

    return this.dashboardService.getOrderDashboardStats(store_id, from, to, group_by);
  }
}
