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
  ForbiddenException,
} from '@nestjs/common';
import { DashboardService } from './dashboard.service';
import { JwtAuthGuard } from 'src/auth/jwt-auth.guard';
import { CreateDashboardDto } from './dto/create-dashboard.dto';
import { UserRole } from 'src/config/constants';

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
    @Req() req,
    @Query('store_id', ParseIntPipe) store_id: number,
    @Query('from_date') from_date?: string,
    @Query('to_date') to_date?: string,
    @Query('group_by') group_by: 'day' | 'week' | 'month' | 'time' = 'day'
  ) {
    const orgCode = req.headers['org-code'] || '';
    // Validate group_by parameter to prevent SQL injection
    const allowedGroupBy = ['day', 'week', 'month', 'time'];
    if (!allowedGroupBy.includes(group_by)) {
      throw new BadRequestException('Invalid group_by parameter. Allowed values: day, week, month, time');
    }

    let from: Date | undefined;
    let to: Date | undefined;

    // Validate and parse date parameters with proper timezone handling
    if (from_date) {
      // Parse date and set to start of day in IST (UTC+5:30)
      const [year, month, day] = from_date.split('-').map(Number);
      from = new Date(Date.UTC(year, month - 1, day - 1, 18, 30, 0, 0)); // Previous day 18:30 UTC = 00:00 IST
      if (isNaN(from.getTime())) {
        throw new BadRequestException('Invalid from_date format. Use YYYY-MM-DD format');
      }
    }

    if (to_date) {
      // Parse date and set to end of day in IST (UTC+5:30)
      const [year, month, day] = to_date.split('-').map(Number);
      to = new Date(Date.UTC(year, month - 1, day, 18, 29, 59, 999)); // 18:29:59 UTC = 23:59:59 IST
      if (isNaN(to.getTime())) {
        throw new BadRequestException('Invalid to_date format. Use YYYY-MM-DD format');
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

    // Debug logging for date parsing
    console.log('🗓️ Controller Date Debug:', {
      input_from_date: from_date,
      input_to_date: to_date,
      parsed_from: from?.toISOString(),
      parsed_to: to?.toISOString(),
      store_id,
      group_by
    });

    return this.dashboardService.getOrderDashboardStats(store_id, orgCode, from, to, group_by);
  }

  @UseGuards(JwtAuthGuard)
  @Get('super-admin')
  async getKpiSummary(@Req() req: any, @Query('filter') filter = 'this_month') {
    return this.dashboardService.getKpiSummary(req.user, filter);
  }

  @UseGuards(JwtAuthGuard)
  @Get('overall')
  async getOverallKpiSummary(
    @Req() req: any,
    @Query('filter') filter = 'this_month'
  ) {
    const user = req.user;
    const orgCode = req.headers['org-code'] || '';

    const roles = user.roles || [];

    const isSuper =
      roles.some(r => r === UserRole.SuperAdmin) ||
      roles.some(r => r === UserRole.SuperUser) ||
      roles.some(r => r === UserRole.SupportAdmin);

    const isStoreAdmin =
      roles.some(r => r === UserRole.StoreAdmin);

    if (isSuper) {
      return this.dashboardService.getKpiSummary(user, filter, orgCode);
    }

    if (isStoreAdmin) {
      return this.dashboardService.getStoreAdminKpiSummary(user, filter, orgCode);
    }

    throw new ForbiddenException(
      'You are not authorized to access this resource'
    );
  }

}
