import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CatalogTaxPolicy } from './catalog-tax-policy.entity';
import { UpdateCatalogTaxPolicyDto } from './dto/update-catalog-tax-policy.dto';

const DEFAULT_GST_SLABS = [0, 5, 12, 18, 28];

export interface CatalogProductTaxSnapshot {
  minProductTax: number;
  fixedProductTax: boolean;
}

export interface CatalogTaxPolicyResponse extends CatalogProductTaxSnapshot {
  minSellerCommission: number;
  fixedSellerCommission: boolean;
  tax_select_options: { label: string; value: string }[];
}

@Injectable()
export class CatalogTaxPolicyService {
  constructor(
    @InjectRepository(CatalogTaxPolicy)
    private readonly repo: Repository<CatalogTaxPolicy>,
  ) {}

  private getDefaultSellerCommission(): number {
    return process.env.ORG_CODE === 'tazty' ? 8 : 5;
  }

  private parseNum(v: string | undefined): number {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
  }

  round2(n: number): number {
    return Math.round((n + Number.EPSILON) * 100) / 100;
  }

  async getOrCreateRow(): Promise<CatalogTaxPolicy> {
    let row = await this.repo.findOne({ where: {}, order: { id: 'ASC' } });
    if (!row) {
      row = this.repo.create({
        min_product_tax: '0',
        min_seller_commission: String(this.getDefaultSellerCommission()),
        fixed_product_tax: false,
        fixed_seller_commission: false,
      });
      await this.repo.save(row);
    }
    return row;
  }

  async getProductTaxSnapshot(): Promise<CatalogProductTaxSnapshot> {
    const row = await this.getOrCreateRow();
    return {
      minProductTax: this.round2(this.parseNum(row.min_product_tax)),
      fixedProductTax: !!row.fixed_product_tax,
    };
  }

  async getPolicyResponse(): Promise<CatalogTaxPolicyResponse> {
    const row = await this.getOrCreateRow();
    if (
      this.parseNum(row.min_seller_commission) === 0 &&
      row.fixed_seller_commission
    ) {
      row.min_seller_commission = String(this.getDefaultSellerCommission());
      await this.repo.save(row);
    }
    const minTax = this.round2(this.parseNum(row.min_product_tax));
    const fixedTax = !!row.fixed_product_tax;
    const snap: CatalogProductTaxSnapshot = {
      minProductTax: minTax,
      fixedProductTax: fixedTax,
    };
    return {
      ...snap,
      minSellerCommission: this.round2(
        this.parseNum(row.min_seller_commission),
      ),
      fixedSellerCommission: !!row.fixed_seller_commission,
      tax_select_options: this.buildTaxSelectOptions(snap),
    };
  }

  buildTaxSelectOptions(snapshot: CatalogProductTaxSnapshot): {
    label: string;
    value: string;
  }[] {
    const min = this.round2(snapshot.minProductTax);
    if (snapshot.fixedProductTax) {
      return [{ label: `${min}%`, value: String(min) }];
    }
    const seen = new Set<number>();
    for (const s of DEFAULT_GST_SLABS) {
      if (s + 1e-9 >= min) seen.add(s);
    }
    seen.add(min);
    return [...seen]
      .filter((n) => n <= 100)
      .sort((a, b) => a - b)
      .map((n) => ({ label: `${n}%`, value: String(n) }));
  }

  validateProductGstAgainstSnapshot(
    gstRaw: number,
    policy: CatalogProductTaxSnapshot,
  ): string | null {
    if (!Number.isFinite(gstRaw) || gstRaw < 0 || gstRaw > 100) {
      return 'GST must be a number between 0 and 100';
    }
    const gst = this.round2(gstRaw);
    const min = this.round2(policy.minProductTax);
    if (policy.fixedProductTax) {
      if (Math.abs(gst - min) > 0.009) {
        return `GST is fixed at ${min}% for this marketplace; got ${gst}%`;
      }
      return null;
    }
    if (gst + 1e-9 < min) {
      return `GST must be at least ${min}% (current policy minimum)`;
    }
    return null;
  }

  coercePersistedProductGst(
    validatedGst: number,
    policy: CatalogProductTaxSnapshot,
  ): number {
    if (policy.fixedProductTax) {
      return this.round2(policy.minProductTax);
    }
    return this.round2(validatedGst);
  }

  exportProductGstDisplay(
    storedGst: number,
    policy: CatalogProductTaxSnapshot,
  ): number {
    if (policy.fixedProductTax) {
      return this.round2(policy.minProductTax);
    }
    return this.round2(Number.isFinite(storedGst) ? storedGst : 0);
  }

  async updatePolicy(dto: UpdateCatalogTaxPolicyDto): Promise<CatalogTaxPolicyResponse> {
    const row = await this.getOrCreateRow();
    row.min_product_tax = String(this.round2(dto.min_product_tax));
    row.min_seller_commission = String(this.round2(dto.min_seller_commission));
    row.fixed_product_tax = dto.fixed_product_tax;
    row.fixed_seller_commission = dto.fixed_seller_commission;
    await this.repo.save(row);
    return this.getPolicyResponse();
  }
}
