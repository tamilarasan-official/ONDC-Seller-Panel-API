import {
  BadRequestException,
  Injectable,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Order } from '../orders/entities/order.entity';
import { format, startOfDay, endOfDay } from 'date-fns';

export interface PlaystoreReviewRow {
  date: string;
  customer_name: string;
  shop_name: string;
  customer_number: string;
  status: string;
  review: string;
  store_order_count: number;
  total_orders: number;
}

export interface PlaystoreReviewReportResult {
  total_orders: number;
  store_order_counts: { shop_name: string; order_count: number }[];
  rows: PlaystoreReviewRow[];
}

@Injectable()
export class ReportService {
  constructor(
    @InjectRepository(Order)
    private readonly orderRepository: Repository<Order>,
  ) {}

  async getPlaystoreReviewCustomersReport(
    fromDate: string,
    toDate: string,
    downloadable: boolean,
    orgCode: string,
  ): Promise<PlaystoreReviewReportResult | { csv: string; filename: string }> {
    if (!orgCode || !orgCode.trim()) {
      throw new BadRequestException(
        'Organization code is required. Please include org-code header.',
      );
    }

    const from = this.parseDate(fromDate);
    const to = this.parseDate(toDate);
    if (from > to) {
      throw new BadRequestException('from_date must be before or equal to to_date');
    }

    const fromStart = startOfDay(from);
    const toEnd = endOfDay(to);

    const orders = await this.orderRepository
      .createQueryBuilder('order')
      .leftJoinAndSelect('order.customer', 'customer')
      .leftJoinAndSelect('order.store', 'store')
      .where('order.created_at BETWEEN :fromStart AND :toEnd', {
        fromStart: fromStart,
        toEnd: toEnd,
      })
      .andWhere('LOWER(store.organization_code) = LOWER(:orgCode)', {
        orgCode: orgCode.trim(),
      })
      .orderBy('order.created_at', 'ASC')
      .getMany();

    const totalOrders = orders.length;
    const storeOrderCountMap = new Map<string, number>();
    for (const order of orders) {
      const shopName =
        order.store_data?.name ?? order.store?.name ?? '';
      const key = shopName || 'Unknown';
      storeOrderCountMap.set(key, (storeOrderCountMap.get(key) ?? 0) + 1);
    }

    const storeOrderCounts = Array.from(storeOrderCountMap.entries()).map(
      ([shop_name, order_count]) => ({ shop_name, order_count }),
    );

    const allRows: PlaystoreReviewRow[] = orders.map((order) => {
      const orderDate = order.created_at;
      const customerName =
        order.billing_address_snapshot?.name ??
        order.customer?.name ??
        '';
      const shopName =
        order.store_data?.name ?? order.store?.name ?? '';
      const customerNumber =
        order.billing_address_snapshot?.phone ??
        order.customer?.phone ??
        '';
      const storeOrderCount = storeOrderCountMap.get(shopName || 'Unknown') ?? 0;

      return {
        date: format(orderDate, 'dd/MM/yy'),
        customer_name: customerName,
        shop_name: shopName,
        customer_number: customerNumber,
        store_order_count: storeOrderCount,
        total_orders: totalOrders,
        status: '',
        review: '',
      };
    });

    // One row per customer per store per date (avoid same customer repeated for same date + store)
    const seenDateStoreCustomer = new Set<string>();
    const rows: PlaystoreReviewRow[] = [];
    for (const row of allRows) {
      const key = `${row.date}|${row.shop_name}|${row.customer_number}`;
      if (seenDateStoreCustomer.has(key)) continue;
      seenDateStoreCustomer.add(key);
      rows.push(row);
    }

    // Avoid repeating the same date: show date only on first row of each day
    let prevDate = '';
    for (const row of rows) {
      if (row.date === prevDate) {
        row.date = '';
      } else {
        prevDate = row.date;
      }
    }

    if (downloadable) {
      const csv = this.buildCsv(rows);
      const filename = `Customer_Review_${format(from, 'yyyy-MM-dd')}_to_${format(to, 'yyyy-MM-dd')}.csv`;
      return { csv, filename };
    }

    return { total_orders: totalOrders, store_order_counts: storeOrderCounts, rows };
  }

  private parseDate(dateStr: string): Date {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
    if (!match) {
      throw new BadRequestException(
        `Invalid date: ${dateStr}. Use YYYY-MM-DD format.`,
      );
    }
    const [, y, m, d] = match;
    const year = parseInt(y!, 10);
    const month = parseInt(m!, 10) - 1;
    const day = parseInt(d!, 10);
    const parsed = new Date(year, month, day);
    if (parsed.getFullYear() !== year || parsed.getMonth() !== month || parsed.getDate() !== day) {
      throw new BadRequestException(
        `Invalid date: ${dateStr}. Use YYYY-MM-DD format.`,
      );
    }
    return parsed;
  }

  private buildCsv(rows: PlaystoreReviewRow[]): string {
    const header = 'DATE,CUSTOMER NAME,SHOP NAME,CUSTOMER NUMBER,STORE ORDER COUNT,TOTAL ORDERS,STATUS,REVIEW';
    const escape = (v: string | number) => {
      const s = String(v ?? '');
      if (s.includes(',') || s.includes('"') || s.includes('\n')) {
        return `"${s.replace(/"/g, '""')}"`;
      }
      return s;
    };
    const lines = [
      header,
      ...rows.map((r) =>
        [
          r.date,
          r.customer_name,
          r.shop_name,
          r.customer_number,
          r.store_order_count,
          r.total_orders,
          r.status,
          r.review,
        ]
          .map(escape)
          .join(','),
      ),
    ];
    return lines.join('\n');
  }
}
