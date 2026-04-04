import { Module } from '@nestjs/common';
import { TaxReportsSuperAdminGuard } from './guards/super-admin.guard';
import { TaxReportsController } from './tax-reports.controller';
import { TaxReportsService } from './tax-reports.service';

@Module({
  controllers: [TaxReportsController],
  providers: [TaxReportsService, TaxReportsSuperAdminGuard],
})
export class TaxReportsModule {}
