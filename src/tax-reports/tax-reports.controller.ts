import {
  Controller,
  Get,
  Query,
  Res,
  UseGuards,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import { Response } from 'express';
import { JwtAuthGuard } from 'src/auth/jwt-auth.guard';
import { TaxReportsAccessGuard } from './guards/tax-reports-access.guard';
import { TaxReportsQueryDto } from './dto/tax-reports-query.dto';
import { TaxReportsService } from './tax-reports.service';

@Controller('tax-reports')
@UseGuards(JwtAuthGuard, TaxReportsAccessGuard)
@UsePipes(new ValidationPipe({ transform: true, whitelist: true }))
export class TaxReportsController {
  constructor(private readonly taxReportsService: TaxReportsService) {}

  @Get('b2c')
  async b2c(@Query() query: TaxReportsQueryDto) {
    return this.taxReportsService.getB2c(query);
  }

  @Get('b2c/export')
  async b2cExport(
    @Query() query: TaxReportsQueryDto,
    @Res({ passthrough: false }) res: Response,
  ) {
    const buf = await this.taxReportsService.exportB2cCsv(query);
    const filename = `tax-report-b2c-${query.from}_${query.to}.xlsx`;
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${filename}"`,
    );
    res.send(buf);
  }

  @Get('export')
  async exportAll(
    @Query() query: TaxReportsQueryDto,
    @Res({ passthrough: false }) res: Response,
  ) {
    const buf = await this.taxReportsService.exportAllReportsXlsx(query);
    const filename = `tax-reports-${query.from}_${query.to}.xlsx`;
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${filename}"`,
    );
    res.send(buf);
  }

  @Get('b2b/gst')
  async b2bGst(@Query() query: TaxReportsQueryDto) {
    return this.taxReportsService.getB2bGst(query);
  }

  @Get('b2b/gst/export')
  async b2bGstExport(
    @Query() query: TaxReportsQueryDto,
    @Res({ passthrough: false }) res: Response,
  ) {
    const buf = await this.taxReportsService.exportB2bGstCsv(query);
    const filename = `tax-report-b2b-gst-${query.from}_${query.to}.xlsx`;
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${filename}"`,
    );
    res.send(buf);
  }

  @Get('b2b/non-gst')
  async b2bNonGst(@Query() query: TaxReportsQueryDto) {
    return this.taxReportsService.getB2bNonGst(query);
  }

  @Get('b2b/non-gst/export')
  async b2bNonGstExport(
    @Query() query: TaxReportsQueryDto,
    @Res({ passthrough: false }) res: Response,
  ) {
    const buf = await this.taxReportsService.exportB2bNonGstCsv(query);
    const filename = `tax-report-b2b-non-gst-${query.from}_${query.to}.xlsx`;
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${filename}"`,
    );
    res.send(buf);
  }
}
