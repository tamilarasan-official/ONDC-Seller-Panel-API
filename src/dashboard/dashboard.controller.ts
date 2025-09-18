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
  constructor(private readonly dashboardService: DashboardService) {}

  @UseGuards(JwtAuthGuard)
  @Post()
  async getDashboardOverview(
    @Req() req: any,
    @Body() body: CreateDashboardDto,
  ) {
    const orgCode = req.headers['org-code'] || '';
    return this.dashboardService.getDashboardOverview(req.user, body,orgCode);
  }
}
