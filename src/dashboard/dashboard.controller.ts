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
import { StoreOverallKpiQueryDto } from './dto/store-overall-kpi-query.dto';

function parseStoreIdsQuery(raw?: string): number[] {
  if (!raw?.trim()) return [];
  return [
    ...new Set(
      raw
        .split(',')
        .map((s) => Number(s.trim()))
        .filter((n) => Number.isInteger(n) && n > 0),
    ),
  ];
}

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

  @UseGuards(JwtAuthGuard)
  @Get('overview')
  async getOrderDashboardStats(
    @Req() req,
    @Query('store_id', ParseIntPipe) store_id: number,
    @Query('from_date') from_date?: string,
    @Query('to_date') to_date?: string,
    @Query('group_by') group_by: 'day' | 'week' | 'month' | 'time' = 'day'
  ) {
    const orgCode = req.headers['org-code'] || '';
    const user = req.user;

    // Validate store access before processing (multi-tenant isolation)
    const userStoreIds = Array.isArray(user?.stores)
      ? user.stores.map((s: any) => typeof s === 'number' ? s : s.id)
      : [];
    const roleIds = Array.isArray(user?.roles)
      ? user.roles.map((r: any) => (typeof r === 'number' ? r : r.id))
      : [];
    const isSuperAdminOrUser =
      roleIds.includes(UserRole.SuperAdmin) || roleIds.includes(UserRole.SuperUser);
    if (!isSuperAdminOrUser && !userStoreIds.includes(store_id)) {
      throw new ForbiddenException(
        `Store ${store_id} is not assigned to this user`,
      );
    }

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

    return this.dashboardService.getOrderDashboardStats(store_id, orgCode, from, to, group_by);
  }

  // @UseGuards(JwtAuthGuard)
  // @Get('super-admin')
  // async getKpiSummary(@Req() req: any, @Query('filter') filter = 'this_month') {
  //   return this.dashboardService.getKpiSummary(req.user, filter);
  // }

  @UseGuards(JwtAuthGuard)
  @Get('overall')
  async getOverallKpiSummary(
    @Req() req: any,
    @Query() query: StoreOverallKpiQueryDto,
  ) {
    const {
      filter,
      store_id,
      from_date,
      to_date,
      store_ids: storeIdsQuery,
    } = query;

    let from: Date | undefined;
    let to: Date | undefined;

    if (
      filter &&
      ![
        'today',
        'this_week',
        'this_month',
        'last_7_days',
        'last_30_days',
        'selection',
      ].includes(filter)
    ) {
      throw new BadRequestException(
        'filter type is invalid. Allowed values: today, this_week, this_month, last_7_days, last_30_days, selection',
      );
    }

    if (filter === 'selection' && from_date && to_date) {
      const [year, month, day] = from_date.split('-').map(Number);
      from = new Date(Date.UTC(year, month - 1, day - 1, 18, 30, 0, 0)); // Previous day 18:30 UTC = 00:00 IST
      if (isNaN(from.getTime())) {
        throw new BadRequestException('Invalid from_date format. Use YYYY-MM-DD format');
      }

      const [to_year, to_month, to_day] = to_date.split('-').map(Number);
      to = new Date(Date.UTC(to_year, to_month - 1, to_day, 18, 29, 59, 999)); // 18:29:59 UTC = 23:59:59 IST
      if (isNaN(to.getTime())) {
        throw new BadRequestException('Invalid to_date format. Use YYYY-MM-DD format');
      }

      if (from > to) {
        throw new BadRequestException('from_date cannot be later than to_date');
      }
    }

    const searchFilter: {
      type: string;
      from?: Date;
      to?: Date;
      from_date?: string;
      to_date?: string;
    } = {
      type: filter,
      from,
      to,
      ...(filter === 'selection' && from_date && to_date
        ? { from_date, to_date }
        : {}),
    };

    const user = req.user;
    const orgCode = req.headers['org-code'] || '';
    const deviceTypeHeader = req.headers['x-device-type'] || req.get?.('X-Device-Type');
    const versionCodeHeader = req.headers['x-version-code'] || req.get?.('X-Version-Code');
    const versionCode = versionCodeHeader ? Number(versionCodeHeader) : undefined;

    const roles = user.roles || [];

    const isSuper =
      roles.some(r => r === UserRole.SuperAdmin) ||
      roles.some(r => r === UserRole.SuperUser) ||
      roles.some(r => r === UserRole.SupportAdmin);

    const isStoreAdmin =
      roles.some(r => r === UserRole.StoreAdmin);
    const isStoreUser =
      roles.some(r => r === UserRole.StoreUser);

    const storeIdNum =
      typeof store_id === 'number'
        ? store_id
        : store_id
          ? Number(store_id)
          : undefined;

    const hasValidStoreId =
      storeIdNum !== undefined &&
      !Number.isNaN(storeIdNum) &&
      storeIdNum > 0;

    const superScopedIds = parseStoreIdsQuery(storeIdsQuery);

    // Super roles: org-wide or optional store_ids; takes precedence if user also has store-staff roles
    if (isSuper && !hasValidStoreId) {
      return this.dashboardService.getOverallKpiSummary(
        user,
        searchFilter,
        orgCode,
        superScopedIds.length ? superScopedIds : undefined,
      );
    }

    if (isStoreAdmin || isStoreUser || (isSuper && hasValidStoreId)) {
      if (!hasValidStoreId) {
        const userStoreIds = Array.isArray(user?.stores)
          ? user.stores.map((s: any) => (typeof s === 'number' ? s : s.id))
          : [];

        return this.dashboardService.getOverallKpiSummary(
          user,
          searchFilter,
          orgCode,
          userStoreIds,
        );
      }

      return this.dashboardService.getStoreKpiSummary(
        user,
        Number(storeIdNum),
        searchFilter,
        orgCode,
      );
    }

    throw new ForbiddenException(
      'You are not authorized to access this resource',
    );
  }

}
