import {
  Controller,
  Get,
  Query,
  UseGuards,
  Res,
  Req,
  StreamableFile,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { SuperAdminOrSuperUserGuard } from './guards/super-admin-or-super-user.guard';
import { ReportService } from './report.service';
import { PlaystoreReviewReportQueryDto } from './dto/playstore-review-report-query.dto';
import { ResponseDto } from '../shared/response.dto';

@Controller('reports')
@UseGuards(JwtAuthGuard, SuperAdminOrSuperUserGuard)
export class ReportController {
  constructor(private readonly reportService: ReportService) {}

  @Get('playstore-review-customers')
  async getPlaystoreReviewCustomersReport(
    @Query() query: PlaystoreReviewReportQueryDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { from_date, to_date, downloadable = false } = query;
    const orgCode = (req.headers['org-code'] as string) || '';

    const result = await this.reportService.getPlaystoreReviewCustomersReport(
      from_date,
      to_date,
      !!downloadable,
      orgCode,
    );

    if ('csv' in result) {
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${result.filename}"`,
      );
      res.setHeader('Content-Type', 'text/csv');
      return new StreamableFile(Buffer.from(result.csv, 'utf-8'));
    }

    return new ResponseDto(
      true,
      'Playstore review customers report retrieved successfully',
      200,
      result,
    );
  }
}
