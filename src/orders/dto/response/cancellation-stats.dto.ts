export class CancellationStatsDto {
    cancelledCount: number;  // Cancelled orders that are NOT refunded
    refundedCount: number;   // Cancelled orders that are refunded or partially refunded
}
