import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Role } from 'src/roles/entities/role.entity';
import { TaxReportsController } from './tax-reports.controller';
import { TaxReportsService } from './tax-reports.service';
import { TaxReportsAccessGuard } from './guards/tax-reports-access.guard';

@Module({
  imports: [TypeOrmModule.forFeature([Role])],
  controllers: [TaxReportsController],
  providers: [TaxReportsService, TaxReportsAccessGuard],
})
export class TaxReportsModule {}
