import {
  Controller,
  Get,
  Query,
  Req,
  Res,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { ResponseDto } from '../shared/response.dto';
import { TaxReportsCombinedExportQueryDto } from './dto/tax-reports-combined-export.dto';
import { TaxReportsExportQueryDto, TaxReportsQueryDto } from './dto/tax-reports-query.dto';
import { TaxReportsSuperAdminGuard } from './guards/super-admin.guard';
import { TaxReportsService } from './tax-reports.service';

@Controller('tax-reports')
@UseGuards(JwtAuthGuard, TaxReportsSuperAdminGuard)
export class TaxReportsController {
  constructor(private readonly taxReportsService: TaxReportsService) {}

  private org(req: Request): string {
    return String(req.headers['org-code'] ?? '').trim();
  }

  @Get('b2c')
  async b2c(@Query() query: TaxReportsQueryDto, @Req() req: Request) {
    const data = await this.taxReportsService.b2cList(this.org(req), query);
    return new ResponseDto(true, 'B2C tax report', 200, data);
  }

  @Get('b2c/export')
  async b2cExport(
    @Query() query: TaxReportsExportQueryDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const org = this.org(req);
    const out = await this.taxReportsService.b2cExport(org, query);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="tax_report_b2c_${query.from}_to_${query.to}.xlsx"`,
    );
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    return new StreamableFile(out);
  }

  @Get('b2b/gst')
  async b2bGst(@Query() query: TaxReportsQueryDto, @Req() req: Request) {
    const data = await this.taxReportsService.b2bList(this.org(req), query, true);
    return new ResponseDto(true, 'B2B GST tax report', 200, data);
  }

  @Get('b2b/gst/export')
  async b2bGstExport(
    @Query() query: TaxReportsExportQueryDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const org = this.org(req);
    const out = await this.taxReportsService.b2bExport(org, query, true);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="tax_report_b2b_gst_${query.from}_to_${query.to}.xlsx"`,
    );
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    return new StreamableFile(out);
  }

  @Get('b2b/non-gst')
  async b2bNonGst(@Query() query: TaxReportsQueryDto, @Req() req: Request) {
    const data = await this.taxReportsService.b2bList(this.org(req), query, false);
    return new ResponseDto(true, 'B2B non-GST tax report', 200, data);
  }

  @Get('export-all')
  async exportAll(
    @Query() query: TaxReportsCombinedExportQueryDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const org = this.org(req);
    const out = await this.taxReportsService.exportAllCombined(org, query.from, query.to);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="tax_reports_all_${query.from}_to_${query.to}.xlsx"`,
    );
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    return new StreamableFile(out);
  }

  @Get('b2b/non-gst/export')
  async b2bNonGstExport(
    @Query() query: TaxReportsExportQueryDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const org = this.org(req);
    const out = await this.taxReportsService.b2bExport(org, query, false);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="tax_report_b2b_non_gst_${query.from}_to_${query.to}.xlsx"`,
    );
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    return new StreamableFile(out);
  }
}
