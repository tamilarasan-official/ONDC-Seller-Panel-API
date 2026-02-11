import { OrderListResponseDto } from './order-response.dto';
import { CancellationStatsDto } from './cancellation-stats.dto';

export class OrderListPaginatedResponseDto {
    orders: OrderListResponseDto[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
    cancellationStats?: CancellationStatsDto; // Optional, only present when searching for "cancelled"
}
