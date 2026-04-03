import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CatalogTaxPolicy } from './catalog-tax-policy.entity';
import { CatalogTaxPolicyService } from './catalog-tax-policy.service';

@Module({
  imports: [TypeOrmModule.forFeature([CatalogTaxPolicy])],
  providers: [CatalogTaxPolicyService],
  exports: [CatalogTaxPolicyService],
})
export class CatalogTaxPolicyModule {}
