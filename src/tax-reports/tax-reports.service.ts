import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import * as XLSX from 'xlsx';
import { TaxReportsExportQueryDto, TaxReportsQueryDto } from './dto/tax-reports-query.dto';

export type B2cTaxRow = {
  invoice_id: number;
  invoice_date: string;
  vendor_name: string;
  customer_name: string;
  taxable_amount: string;
  igst_5pct: string;
  delivery_fee: string;
  delivery_gst: string;
  net_payable: string;
};

export type B2bTaxRow = {
  /** Business settlement reference (store_settlement.settlement_id); fallback S-{pk} when unset */
  settlement_id: string;
  invoice_id: number | null;
  invoice_date: string | null;
  order_id: number;
  vendor_name: string;
  vendor_gst_no: string | null;
  taxable_amount: string;
  commission_amount: string;
  commission_tax: string;
  tcs_amount: string;
  net_payout: string;
  commission_percentage: string;
  settlement_date: string;
};

const B2C_HEADERS = [
  'INVOICE ID',
  'INVOICE DATE',
  'VENDOR NAME',
  'CUSTOMER NAME',
  'TAXABLE AMOUNT',
  'IGST (5%)',
  'DELIVERY FEE',
  'GST ON DELIVERY CHARGES (IGST 18%)',
  'NET PAYABLE AMOUNT',
] as const;

const B2B_GST_HEADERS = [
  'INVOICE ID',
  'INVOICE DATE',
  'VENDOR NAME',
  'VENDOR GST NO',
  'TAXABLE AMOUNT',
  'COMMISSION AMOUNT',
  'COMMISSION TAX IGST(18%)',
  'TCS AMOUNT',
  'NET PAYABLE AMOUNT',
  'COMMISSION PERCENTAGE',
  'SETTLEMENT DATE',
] as const;

const B2B_NON_GST_HEADERS = [
  'INVOICE ID',
  'INVOICE DATE',
  'VENDOR NAME',
  'TAXABLE AMOUNT',
  'COMMISSION AMOUNT',
  'COMMISSION TAX IGST(18%)',
  'TCS AMOUNT',
  'NET PAYABLE AMOUNT',
  'COMMISSION PERCENTAGE',
  'SETTLEMENT DATE',
] as const;

@Injectable()
export class TaxReportsService {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  private parseUtcRange(fromStr: string, toStr: string): { start: Date; endExclusive: Date } {
    const start = new Date(`${fromStr}T00:00:00.000Z`);
    const endExclusive = new Date(`${toStr}T00:00:00.000Z`);
    endExclusive.setUTCDate(endExclusive.getUTCDate() + 1);
    if (!(start.getTime() < endExclusive.getTime())) {
      throw new BadRequestException('from must be before or equal to to');
    }
    return { start, endExclusive };
  }

  private excludedStoreIds(): number[] {
    const raw = process.env.TAX_REPORT_EXCLUDED_STORE_IDS ?? '1264';
    return raw
      .split(',')
      .map((s) => parseInt(s.trim(), 10))
      .filter((n) => !Number.isNaN(n));
  }

  private assertOrg(orgCode: string) {
    if (!orgCode?.trim()) {
      throw new BadRequestException(
        'Organization code is required. Please include org-code header.',
      );
    }
  }

  private b2cBaseWhere(): string {
    return `
      i.type::text = 'bill'
      AND LOWER(TRIM(o.status)) = 'completed'
      AND i.created_at >= $1 AND i.created_at < $2
      AND LOWER(TRIM(s.organization_code)) = LOWER(TRIM($3))
      AND (cardinality($4::int[]) = 0 OR NOT (o."storeId" = ANY($4::int[])))
    `;
  }

  private b2bBaseWhere(gstOnly: boolean): string {
    const gstClause = gstOnly
      ? `AND NULLIF(TRIM(s.gst_no), '') IS NOT NULL`
      : `AND NULLIF(TRIM(s.gst_no), '') IS NULL`;
    return `
      ss.created_at >= $1 AND ss.created_at < $2
      AND LOWER(TRIM(s.organization_code)) = LOWER(TRIM($3))
      AND (cardinality($4::int[]) = 0 OR NOT (s.id = ANY($4::int[])))
      AND os.settled_by_type::text = 'store'
      AND LOWER(TRIM(o.status)) <> 'cancelled'
      ${gstClause}
    `;
  }

  async b2cList(
    orgCode: string,
    q: TaxReportsQueryDto,
  ): Promise<{ rows: B2cTaxRow[]; total: number; page: number; limit: number }> {
    this.assertOrg(orgCode);
    const { start, endExclusive } = this.parseUtcRange(q.from, q.to);
    const excluded = this.excludedStoreIds();
    const page = q.page ?? 1;
    const limit = q.limit ?? 50;
    const offset = (page - 1) * limit;

    const params = [start, endExclusive, orgCode.trim(), excluded];
    const countRows = await this.dataSource.query(
      `
      SELECT COUNT(*)::int AS cnt
      FROM invoice i
      INNER JOIN "order" o ON o.id = i.order_id
      INNER JOIN store s ON s.id = o."storeId"
      WHERE ${this.b2cBaseWhere()}
      `,
      params,
    );
    const total = Number(countRows[0]?.cnt ?? 0);

    const rows = await this.dataSource.query(
      `
      SELECT
        i.id AS invoice_id,
        to_char(i.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS invoice_date,
        COALESCE(o."store_data"->>'name', s.name) AS vendor_name,
        COALESCE(o.billing_address_snapshot->>'name', c.name, '') AS customer_name,
        ROUND(o.sub_total::numeric, 2)::text AS taxable_amount,
        ROUND((COALESCE(o.cgst, 0) + COALESCE(o.sgst, 0) + COALESCE(o.igst, 0))::numeric, 2)::text AS igst_5pct,
        ROUND(COALESCE(i.shipping_charge, o.shipping_charge, 0)::numeric, 2)::text AS delivery_fee,
        ROUND(COALESCE(i.delivery_fee_tax, o.delivery_fee_tax, 0)::numeric, 2)::text AS delivery_gst,
        ROUND(o.total_amount::numeric, 2)::text AS net_payable
      FROM invoice i
      INNER JOIN "order" o ON o.id = i.order_id
      INNER JOIN store s ON s.id = o."storeId"
      LEFT JOIN customer c ON c.id = o."customerId"
      WHERE ${this.b2cBaseWhere()}
      ORDER BY i.created_at ASC, i.id ASC
      LIMIT $5 OFFSET $6
      `,
      [...params, limit, offset],
    );

    return { rows, total, page, limit };
  }

  async b2bList(
    orgCode: string,
    q: TaxReportsQueryDto,
    gstOnly: boolean,
  ): Promise<{ rows: B2bTaxRow[]; total: number; page: number; limit: number }> {
    this.assertOrg(orgCode);
    const { start, endExclusive } = this.parseUtcRange(q.from, q.to);
    const excluded = this.excludedStoreIds();
    const page = q.page ?? 1;
    const limit = q.limit ?? 50;
    const offset = (page - 1) * limit;
    const params = [start, endExclusive, orgCode.trim(), excluded];

    const countRows = await this.dataSource.query(
      `
      SELECT COUNT(*)::int AS cnt
      FROM store_settlement ss
      INNER JOIN store s ON s.id = ss."storeId"
      INNER JOIN store_settlement_detail ssd ON ssd."settlementId" = ss.id
      INNER JOIN "order" o ON o.id = ssd."orderId"
      INNER JOIN order_settlement os ON os."orderId" = o.id
      WHERE ${this.b2bBaseWhere(gstOnly)}
      `,
      params,
    );
    const total = Number(countRows[0]?.cnt ?? 0);

    const rows = await this.dataSource.query(
      `
      SELECT
        COALESCE(NULLIF(TRIM(ss.settlement_id), ''), 'S-' || ss.id::text) AS settlement_id,
        inv.id AS invoice_id,
        COALESCE(
          to_char(inv.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD'),
          to_char(o.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD')
        ) AS invoice_date,
        o.id AS order_id,
        s.name AS vendor_name,
        NULLIF(TRIM(s.gst_no), '') AS vendor_gst_no,
        ROUND(
          (CASE
            WHEN NULLIF(TRIM(s.gst_no), '') IS NULL THEN o.sub_total
            ELSE os.gross
          END)::numeric,
          2
        )::text AS taxable_amount,
        ROUND(os.commission_amount::numeric, 2)::text AS commission_amount,
        ROUND(os.tax_amount::numeric, 2)::text AS commission_tax,
        ROUND(os.tcs_amount::numeric, 2)::text AS tcs_amount,
        ROUND(os.net_payout::numeric, 2)::text AS net_payout,
        CASE
          WHEN NULLIF(TRIM(s.gst_no), '') IS NULL AND o.sub_total::numeric > 0
            THEN ROUND((os.commission_amount::numeric / o.sub_total::numeric) * 100, 2)::text
          WHEN NULLIF(TRIM(s.gst_no), '') IS NOT NULL AND os.gross::numeric > 0
            THEN ROUND((os.commission_amount::numeric / os.gross::numeric) * 100, 2)::text
          ELSE '0'
        END AS commission_percentage,
        to_char(ss.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS settlement_date
      FROM store_settlement ss
      INNER JOIN store s ON s.id = ss."storeId"
      INNER JOIN store_settlement_detail ssd ON ssd."settlementId" = ss.id
      INNER JOIN "order" o ON o.id = ssd."orderId"
      INNER JOIN order_settlement os ON os."orderId" = o.id
      LEFT JOIN LATERAL (
        SELECT i.id, i.created_at
        FROM invoice i
        WHERE i.order_id = o.id
        ORDER BY
          CASE WHEN i.type::text = 'bill' THEN 0 ELSE 1 END,
          i.created_at DESC NULLS LAST,
          i.id DESC
        LIMIT 1
      ) inv ON true
      WHERE ${this.b2bBaseWhere(gstOnly)}
      ORDER BY ss.created_at ASC, ss.id ASC, o.id ASC
      LIMIT $5 OFFSET $6
      `,
      [...params, limit, offset],
    );

    return { rows, total, page, limit };
  }

  private mapB2cToRows(rows: B2cTaxRow[]): (string | number)[][] {
    return rows.map((r) => [
      r.invoice_id,
      r.invoice_date,
      r.vendor_name,
      r.customer_name,
      r.taxable_amount,
      r.igst_5pct,
      r.delivery_fee,
      r.delivery_gst,
      r.net_payable,
    ]);
  }

  private mapB2bGstToRows(rows: B2bTaxRow[]): (string | number)[][] {
    return rows.map((r) => [
      r.settlement_id,
      r.invoice_date ?? '',
      r.vendor_name,
      r.vendor_gst_no ?? '',
      r.taxable_amount,
      r.commission_amount,
      r.commission_tax,
      r.tcs_amount,
      r.net_payout,
      r.commission_percentage,
      r.settlement_date,
    ]);
  }

  private mapB2bNonGstToRows(rows: B2bTaxRow[]): (string | number)[][] {
    return rows.map((r) => [
      r.settlement_id,
      r.invoice_date ?? '',
      r.vendor_name,
      r.taxable_amount,
      r.commission_amount,
      r.commission_tax,
      r.tcs_amount,
      r.net_payout,
      r.commission_percentage,
      r.settlement_date,
    ]);
  }

  async b2cExport(orgCode: string, q: TaxReportsExportQueryDto): Promise<Buffer> {
    const { rows } = await this.b2cAll(orgCode, q.from, q.to);
    const data = this.mapB2cToRows(rows);
    return this.toXlsxBuffer('B2C', [...B2C_HEADERS], data);
  }

  /** B2C + B2B GST + B2B non-GST in one workbook (3 sheets). */
  async exportAllCombined(orgCode: string, from: string, to: string): Promise<Buffer> {
    const [b2c, b2bGst, b2bNonGst] = await Promise.all([
      this.b2cAll(orgCode, from, to),
      this.b2bAll(orgCode, from, to, true),
      this.b2bAll(orgCode, from, to, false),
    ]);

    const b2cData = this.mapB2cToRows(b2c.rows);
    const gstData = this.mapB2bGstToRows(b2bGst.rows);
    const nonGstData = this.mapB2bNonGstToRows(b2bNonGst.rows);

    return this.toXlsxMultiSheet([
      { name: 'B2C', headers: [...B2C_HEADERS], rows: b2cData },
      { name: 'B2B_GST', headers: [...B2B_GST_HEADERS], rows: gstData },
      { name: 'B2B_NonGST', headers: [...B2B_NON_GST_HEADERS], rows: nonGstData },
    ]);
  }

  private async b2cAll(orgCode: string, from: string, to: string): Promise<{ rows: B2cTaxRow[] }> {
    this.assertOrg(orgCode);
    const { start, endExclusive } = this.parseUtcRange(from, to);
    const excluded = this.excludedStoreIds();
    const params = [start, endExclusive, orgCode.trim(), excluded];
    const rows = await this.dataSource.query(
      `
      SELECT
        i.id AS invoice_id,
        to_char(i.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS invoice_date,
        COALESCE(o."store_data"->>'name', s.name) AS vendor_name,
        COALESCE(o.billing_address_snapshot->>'name', c.name, '') AS customer_name,
        ROUND(o.sub_total::numeric, 2)::text AS taxable_amount,
        ROUND((COALESCE(o.cgst, 0) + COALESCE(o.sgst, 0) + COALESCE(o.igst, 0))::numeric, 2)::text AS igst_5pct,
        ROUND(COALESCE(i.shipping_charge, o.shipping_charge, 0)::numeric, 2)::text AS delivery_fee,
        ROUND(COALESCE(i.delivery_fee_tax, o.delivery_fee_tax, 0)::numeric, 2)::text AS delivery_gst,
        ROUND(o.total_amount::numeric, 2)::text AS net_payable
      FROM invoice i
      INNER JOIN "order" o ON o.id = i.order_id
      INNER JOIN store s ON s.id = o."storeId"
      LEFT JOIN customer c ON c.id = o."customerId"
      WHERE ${this.b2cBaseWhere()}
      ORDER BY i.created_at ASC, i.id ASC
      `,
      params,
    );
    return { rows };
  }

  async b2bExport(
    orgCode: string,
    q: TaxReportsExportQueryDto,
    gstOnly: boolean,
  ): Promise<Buffer> {
    const { rows } = await this.b2bAll(orgCode, q.from, q.to, gstOnly);
    if (gstOnly) {
      const data = this.mapB2bGstToRows(rows);
      return this.toXlsxBuffer('B2B_GST', [...B2B_GST_HEADERS], data);
    }
    const data = this.mapB2bNonGstToRows(rows);
    return this.toXlsxBuffer('B2B_NON_GST', [...B2B_NON_GST_HEADERS], data);
  }

  private async b2bAll(
    orgCode: string,
    from: string,
    to: string,
    gstOnly: boolean,
  ): Promise<{ rows: B2bTaxRow[] }> {
    this.assertOrg(orgCode);
    const { start, endExclusive } = this.parseUtcRange(from, to);
    const excluded = this.excludedStoreIds();
    const params = [start, endExclusive, orgCode.trim(), excluded];
    const rows = await this.dataSource.query(
      `
      SELECT
        COALESCE(NULLIF(TRIM(ss.settlement_id), ''), 'S-' || ss.id::text) AS settlement_id,
        inv.id AS invoice_id,
        COALESCE(
          to_char(inv.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD'),
          to_char(o.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD')
        ) AS invoice_date,
        o.id AS order_id,
        s.name AS vendor_name,
        NULLIF(TRIM(s.gst_no), '') AS vendor_gst_no,
        ROUND(
          (CASE
            WHEN NULLIF(TRIM(s.gst_no), '') IS NULL THEN o.sub_total
            ELSE os.gross
          END)::numeric,
          2
        )::text AS taxable_amount,
        ROUND(os.commission_amount::numeric, 2)::text AS commission_amount,
        ROUND(os.tax_amount::numeric, 2)::text AS commission_tax,
        ROUND(os.tcs_amount::numeric, 2)::text AS tcs_amount,
        ROUND(os.net_payout::numeric, 2)::text AS net_payout,
        CASE
          WHEN NULLIF(TRIM(s.gst_no), '') IS NULL AND o.sub_total::numeric > 0
            THEN ROUND((os.commission_amount::numeric / o.sub_total::numeric) * 100, 2)::text
          WHEN NULLIF(TRIM(s.gst_no), '') IS NOT NULL AND os.gross::numeric > 0
            THEN ROUND((os.commission_amount::numeric / os.gross::numeric) * 100, 2)::text
          ELSE '0'
        END AS commission_percentage,
        to_char(ss.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS settlement_date
      FROM store_settlement ss
      INNER JOIN store s ON s.id = ss."storeId"
      INNER JOIN store_settlement_detail ssd ON ssd."settlementId" = ss.id
      INNER JOIN "order" o ON o.id = ssd."orderId"
      INNER JOIN order_settlement os ON os."orderId" = o.id
      LEFT JOIN LATERAL (
        SELECT i.id, i.created_at
        FROM invoice i
        WHERE i.order_id = o.id
        ORDER BY
          CASE WHEN i.type::text = 'bill' THEN 0 ELSE 1 END,
          i.created_at DESC NULLS LAST,
          i.id DESC
        LIMIT 1
      ) inv ON true
      WHERE ${this.b2bBaseWhere(gstOnly)}
      ORDER BY ss.created_at ASC, ss.id ASC, o.id ASC
      `,
      params,
    );
    return { rows };
  }

  /**
   * Sets default column widths (wch ≈ characters) from header + data so long labels
   * (e.g. delivery GST) and vendor names are readable in Excel/LibreOffice.
   */
  private applySheetColWidths(
    ws: XLSX.WorkSheet,
    headers: string[],
    dataRows: (string | number)[][],
  ): void {
    const minWch = 14;
    const maxWch = 52;
    const pad = 2;
    ws['!cols'] = headers.map((h, colIdx) => {
      let len = String(h ?? '').length + pad;
      for (const row of dataRows) {
        const v = row[colIdx];
        if (v !== undefined && v !== null && v !== '') {
          len = Math.max(len, String(v).length + pad);
        }
      }
      return { wch: Math.min(maxWch, Math.max(minWch, len)) };
    });
  }

  private toXlsxBuffer(sheetName: string, headers: string[], rows: (string | number)[][]): Buffer {
    const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);
    this.applySheetColWidths(ws, headers, rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31) || 'Sheet1');
    return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
  }

  private toXlsxMultiSheet(
    sheets: { name: string; headers: string[]; rows: (string | number)[][] }[],
  ): Buffer {
    const wb = XLSX.utils.book_new();
    for (const s of sheets) {
      const ws = XLSX.utils.aoa_to_sheet([s.headers, ...s.rows]);
      this.applySheetColWidths(ws, s.headers, s.rows);
      const safeName = s.name.replace(/[:\\/?*[\]]/g, '_').slice(0, 31) || 'Sheet';
      XLSX.utils.book_append_sheet(wb, ws, safeName);
    }
    return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
  }
}
