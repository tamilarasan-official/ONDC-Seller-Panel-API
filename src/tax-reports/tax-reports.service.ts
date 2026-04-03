import {
  BadRequestException,
  Injectable,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';
import * as XLSX from 'xlsx-js-style';
import { ResponseDto } from 'src/shared/response.dto';
import { TaxReportsQueryDto } from './dto/tax-reports-query.dto';

export type TaxReportRow = Record<string, unknown>;

@Injectable()
export class TaxReportsService {
  private readonly logger = new Logger(TaxReportsService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly configService: ConfigService,
  ) {}

  private parseExcludedStoreIds(): number[] {
    const raw =
      this.configService.get<string>('TAX_REPORT_EXCLUDED_STORE_IDS') ?? '1264';
    return raw
      .split(',')
      .map((x) => parseInt(x.trim(), 10))
      .filter((n) => Number.isFinite(n));
  }

  /** Inclusive `from` / `to` dates → [fromUtcStart, toUtcExclusiveNextDay) for TIMESTAMP compares. */
  private inclusiveRangeToBounds(from: string, to: string): [Date, Date] {
    const fromDate = new Date(`${from}T00:00:00.000Z`);
    const toStart = new Date(`${to}T00:00:00.000Z`);
    if (Number.isNaN(fromDate.getTime()) || Number.isNaN(toStart.getTime())) {
      throw new BadRequestException(
        new ResponseDto(false, 'Invalid from/to date', 400),
      );
    }
    if (toStart < fromDate) {
      throw new BadRequestException(
        new ResponseDto(false, '`to` must be on or after `from`', 400),
      );
    }
    const toExclusive = new Date(toStart);
    toExclusive.setUTCDate(toExclusive.getUTCDate() + 1);
    return [fromDate, toExclusive];
  }

  private async b2cRows(
    from: Date,
    toExclusive: Date,
    excluded: number[],
    limit: number,
    offset: number,
  ): Promise<TaxReportRow[]> {
    return this.dataSource.query(
      `
      SELECT
        o.id AS order_id,
        i.id AS invoice_id,
        to_char(i.created_at, 'YYYY-MM-DD') AS invoice_date,
        s.name AS vendor_name,
        o.shipping_address_snapshot->>'name' AS customer_name,
        o.sub_total AS taxable_amount,
        (o.cgst + o.sgst + o.igst) AS igst_5pct,
        o.shipping_charge AS delivery_fee,
        o.delivery_fee_tax AS gst_on_delivery_igst_18,
        o.total_amount AS net_payable_amount
      FROM "order" AS o
      JOIN invoice AS i ON i.order_id = o.id
      JOIN store AS s ON o."storeId" = s.id
      WHERE o.status = 'completed'
        AND i.type = 'bill'
        AND i.created_at >= $1
        AND i.created_at < $2
        AND NOT (o."storeId" = ANY($3::int[]))
      ORDER BY i.created_at ASC
      LIMIT $4 OFFSET $5
      `,
      [from, toExclusive, excluded, limit, offset],
    );
  }

  private async b2cCount(
    from: Date,
    toExclusive: Date,
    excluded: number[],
  ): Promise<number> {
    const rows = await this.dataSource.query(
      `
      SELECT COUNT(*)::int AS c
      FROM "order" AS o
      JOIN invoice AS i ON i.order_id = o.id
      JOIN store AS s ON o."storeId" = s.id
      WHERE o.status = 'completed'
        AND i.type = 'bill'
        AND i.created_at >= $1
        AND i.created_at < $2
        AND NOT (o."storeId" = ANY($3::int[]))
      `,
      [from, toExclusive, excluded],
    );
    return rows[0]?.c ?? 0;
  }

  private async b2bRows(
    gstStores: boolean,
    from: Date,
    toExclusive: Date,
    excluded: number[],
    limit: number,
    offset: number,
  ): Promise<TaxReportRow[]> {
    const gstClause = gstStores
      ? `AND TRIM(s.gst_no) <> ''`
      : `AND (s.gst_no IS NULL OR TRIM(s.gst_no) = '')`;

    return this.dataSource.query(
      `
      SELECT
        (ss.id::text || '-' || i.id::text) AS row_internal_id,
        ss.settlement_id AS invoice_id,
        to_char(i.created_at, 'YYYY-MM-DD') AS invoice_date,
        s.name AS vendor_name,
        s.gst_no AS vendor_gst_no,
        SUM(o.sub_total) AS taxable_amount,
        SUM(os.commission_amount) AS commission_amount,
        SUM(os.tax_amount) AS commission_tax_igst_18,
        SUM(os.tcs_amount) AS tcs_amount,
        SUM(os.net_payout) AS net_payout_amount,
        CASE
          WHEN SUM(o.sub_total) > 0
            THEN ROUND((SUM(os.commission_amount)::numeric / SUM(o.sub_total)::numeric) * 100, 2)
          ELSE 0
        END AS commission_percentage,
        to_char(ss.settled_at, 'YYYY-MM-DD') AS settlement_date
      FROM store_settlement AS ss
      JOIN store_settlement_detail AS ssd ON ssd."settlementId" = ss.id
      JOIN "order" AS o ON ssd."orderId" = o.id
      JOIN invoice AS i ON i.order_id = o.id AND i.type = 'bill'
      JOIN order_settlement AS os ON os."orderId" = o.id
      JOIN store AS s ON ss."storeId" = s.id
      WHERE os.settled_by_type = 'store'
        AND ss.settlement_status = 'settled'
        AND NOT (ss."storeId" = ANY($3::int[]))
        AND o.status <> 'cancelled'
        AND ss.created_at >= $1
        AND ss.created_at < $2
        ${gstClause}
      GROUP BY
        ss.id,
        ss.created_at,
        ss.settlement_id,
        ss.settled_at,
        i.id,
        i.created_at,
        s.gst_no,
        s.name
      ORDER BY
        ss.created_at ASC NULLS LAST,
        ss.id ASC,
        i.created_at ASC NULLS LAST,
        i.id ASC
      LIMIT $4 OFFSET $5
      `,
      [from, toExclusive, excluded, limit, offset],
    );
  }

  private async b2bCount(
    gstStores: boolean,
    from: Date,
    toExclusive: Date,
    excluded: number[],
  ): Promise<number> {
    const gstClause = gstStores
      ? `AND TRIM(s.gst_no) <> ''`
      : `AND (s.gst_no IS NULL OR TRIM(s.gst_no) = '')`;

    const rows = await this.dataSource.query(
      `
      SELECT COUNT(*)::int AS c FROM (
        SELECT ss.id, i.id
        FROM store_settlement AS ss
        JOIN store_settlement_detail AS ssd ON ssd."settlementId" = ss.id
        JOIN "order" AS o ON ssd."orderId" = o.id
        JOIN invoice AS i ON i.order_id = o.id AND i.type = 'bill'
        JOIN order_settlement AS os ON os."orderId" = o.id
        JOIN store AS s ON ss."storeId" = s.id
        WHERE os.settled_by_type = 'store'
          AND ss.settlement_status = 'settled'
          AND NOT (ss."storeId" = ANY($3::int[]))
          AND o.status <> 'cancelled'
          AND ss.created_at >= $1
          AND ss.created_at < $2
          ${gstClause}
        GROUP BY ss.id, i.id
      ) x
      `,
      [from, toExclusive, excluded],
    );
    return rows[0]?.c ?? 0;
  }

  async getB2c(dto: TaxReportsQueryDto) {
    const excluded = this.parseExcludedStoreIds();
    const [from, toExclusive] = this.inclusiveRangeToBounds(dto.from, dto.to);
    const page = dto.page ?? 1;
    const limit = dto.limit ?? 50;
    const offset = (page - 1) * limit;

    try {
      const [rows, total] = await Promise.all([
        this.b2cRows(from, toExclusive, excluded, limit, offset),
        this.b2cCount(from, toExclusive, excluded),
      ]);
      return new ResponseDto(true, 'B2C tax report', 200, {
        rows,
        total,
        page,
        limit,
      });
    } catch (e) {
      this.logger.error(`B2C tax report failed: ${e?.message}`, e?.stack);
      throw e;
    }
  }

  async getB2bGst(dto: TaxReportsQueryDto) {
    const excluded = this.parseExcludedStoreIds();
    const [from, toExclusive] = this.inclusiveRangeToBounds(dto.from, dto.to);
    const page = dto.page ?? 1;
    const limit = dto.limit ?? 50;
    const offset = (page - 1) * limit;

    const [rows, total] = await Promise.all([
      this.b2bRows(true, from, toExclusive, excluded, limit, offset),
      this.b2bCount(true, from, toExclusive, excluded),
    ]);
    return new ResponseDto(true, 'B2B GST store tax report', 200, {
      rows,
      total,
      page,
      limit,
    });
  }

  async getB2bNonGst(dto: TaxReportsQueryDto) {
    const excluded = this.parseExcludedStoreIds();
    const [from, toExclusive] = this.inclusiveRangeToBounds(dto.from, dto.to);
    const page = dto.page ?? 1;
    const limit = dto.limit ?? 50;
    const offset = (page - 1) * limit;

    const [rows, total] = await Promise.all([
      this.b2bRows(false, from, toExclusive, excluded, limit, offset),
      this.b2bCount(false, from, toExclusive, excluded),
    ]);
    return new ResponseDto(true, 'B2B non-GST store tax report', 200, {
      rows,
      total,
      page,
      limit,
    });
  }

  /** Export column order + human-readable headers (match Tazty invoice report sheets). */
  private static readonly B2C_CSV_COLUMNS: { key: string; header: string }[] = [
    { key: 'invoice_id', header: 'INVOICE ID' },
    { key: 'invoice_date', header: 'INVOICE DATE' },
    { key: 'vendor_name', header: 'VENDOR NAME' },
    { key: 'customer_name', header: 'CUSTOMER NAME' },
    { key: 'taxable_amount', header: 'TAXABLE AMOUNT' },
    { key: 'igst_5pct', header: 'IGST (5%)' },
    { key: 'delivery_fee', header: 'DELIVERY FEE' },
    {
      key: 'gst_on_delivery_igst_18',
      header: 'GST ON DELIVERY CHARGES (IGST 18%)',
    },
    { key: 'net_payable_amount', header: 'NET PAYABLE AMOUNT' },
  ];

  private static readonly B2B_CSV_COLUMNS: { key: string; header: string }[] = [
    { key: 'vendor_gst_no', header: 'VENDOR GST NO' },
    { key: 'invoice_id', header: 'INVOICE ID' },
    { key: 'invoice_date', header: 'INVOICE DATE' },
    { key: 'vendor_name', header: 'VENDOR NAME' },
    { key: 'taxable_amount', header: 'TAXABLE AMOUNT' },
    { key: 'commission_amount', header: 'COMMISSION AMOUNT' },
    {
      key: 'commission_tax_igst_18',
      header: 'COMMISSION TAX IGST(18%)',
    },
    { key: 'tcs_amount', header: 'TCS AMOUNT' },
    { key: 'net_payout_amount', header: 'NET PAYABLE AMOUNT' },
    { key: 'commission_percentage', header: 'COMMISSION PERCENTAGE' },
    { key: 'settlement_date', header: 'SETTLEMENT DATE' },
  ];

  // Non-GST export follows the reference report structure shared by the user.
  private static readonly B2B_NON_GST_CSV_COLUMNS: {
    key: string;
    header: string;
  }[] = [
    { key: 'invoice_id', header: 'INVOICE ID' },
    { key: 'invoice_date', header: 'INVOICE DATE' },
    { key: 'vendor_name', header: 'VENDOR NAME' },
    { key: 'taxable_amount', header: 'TAXABLE AMOUNT' },
    { key: 'commission_amount', header: 'COMMISSION AMOUNT' },
    {
      key: 'commission_tax_igst_18',
      header: 'COMMISSION TAX IGST(18)%',
    },
    { key: 'tcs_amount', header: 'TCS AMOUNT' },
    { key: 'net_payout_amount', header: 'NET PAYABLE AMOUNT' },
    { key: 'commission_percentage', header: 'COMMISSION PERCENTAGE' },
    { key: 'settlement_date', header: 'SETTLEMENT DATE' },
  ];

  private rowsToExcelWithHeaders(
    rows: TaxReportRow[],
    columns: { key: string; header: string }[],
  ) {
    const data = [
      columns.map((c) => c.header),
      ...rows.map((row) => columns.map((c) => row[c.key] ?? '')),
    ];
    const worksheet = XLSX.utils.aoa_to_sheet(data);

    worksheet['!cols'] = columns.map((column) => ({
      wch: Math.max(column.header.length + 2, 14),
    }));

    for (let i = 0; i < columns.length; i += 1) {
      const cellRef = XLSX.utils.encode_cell({ r: 0, c: i });
      if (!worksheet[cellRef]) continue;
      worksheet[cellRef].s = {
        font: { bold: true },
      };
    }
    return worksheet;
  }

  async exportB2cCsv(dto: TaxReportsQueryDto): Promise<Buffer> {
    const excluded = this.parseExcludedStoreIds();
    const [from, toExclusive] = this.inclusiveRangeToBounds(dto.from, dto.to);
    const rows = await this.b2cRows(from, toExclusive, excluded, 500000, 0);
    const workbook = XLSX.utils.book_new();
    const worksheet = this.rowsToExcelWithHeaders(
      rows,
      TaxReportsService.B2C_CSV_COLUMNS,
    );
    XLSX.utils.book_append_sheet(workbook, worksheet, 'B2C');
    return XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
  }

  async exportB2bGstCsv(dto: TaxReportsQueryDto): Promise<Buffer> {
    const excluded = this.parseExcludedStoreIds();
    const [from, toExclusive] = this.inclusiveRangeToBounds(dto.from, dto.to);
    const rows = await this.b2bRows(
      true,
      from,
      toExclusive,
      excluded,
      500000,
      0,
    );
    const workbook = XLSX.utils.book_new();
    const worksheet = this.rowsToExcelWithHeaders(
      rows,
      TaxReportsService.B2B_CSV_COLUMNS,
    );
    XLSX.utils.book_append_sheet(workbook, worksheet, 'B2B-GST Stores');
    return XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
  }

  async exportB2bNonGstCsv(dto: TaxReportsQueryDto): Promise<Buffer> {
    const excluded = this.parseExcludedStoreIds();
    const [from, toExclusive] = this.inclusiveRangeToBounds(dto.from, dto.to);
    const rows = await this.b2bRows(
      false,
      from,
      toExclusive,
      excluded,
      500000,
      0,
    );
    const workbook = XLSX.utils.book_new();
    const worksheet = this.rowsToExcelWithHeaders(
      rows,
      TaxReportsService.B2B_NON_GST_CSV_COLUMNS,
    );
    XLSX.utils.book_append_sheet(workbook, worksheet, 'B2B-Non-GST Stores');
    return XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
  }

  async exportAllReportsXlsx(dto: TaxReportsQueryDto): Promise<Buffer> {
    const excluded = this.parseExcludedStoreIds();
    const [from, toExclusive] = this.inclusiveRangeToBounds(dto.from, dto.to);

    const [b2cRows, b2bGstRows, b2bNonGstRows] = await Promise.all([
      this.b2cRows(from, toExclusive, excluded, 500000, 0),
      this.b2bRows(true, from, toExclusive, excluded, 500000, 0),
      this.b2bRows(false, from, toExclusive, excluded, 500000, 0),
    ]);

    const workbook = XLSX.utils.book_new();

    XLSX.utils.book_append_sheet(
      workbook,
      this.rowsToExcelWithHeaders(b2cRows, TaxReportsService.B2C_CSV_COLUMNS),
      'B2C',
    );
    XLSX.utils.book_append_sheet(
      workbook,
      this.rowsToExcelWithHeaders(b2bGstRows, TaxReportsService.B2B_CSV_COLUMNS),
      'B2B-GST Stores',
    );
    XLSX.utils.book_append_sheet(
      workbook,
      this.rowsToExcelWithHeaders(
        b2bNonGstRows,
        TaxReportsService.B2B_NON_GST_CSV_COLUMNS,
      ),
      'B2B-Non-GST Stores',
    );

    return XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
  }
}
