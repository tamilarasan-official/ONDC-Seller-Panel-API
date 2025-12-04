/**
 * Bulk insert utility for optimizing batch saves
 * Uses raw SQL for faster inserts when inserting multiple records
 */

import { EntityManager, QueryRunner } from 'typeorm';

export class BulkInsertUtil {
  /**
   * Bulk insert StoreAvailableDay entities
   * More efficient than ORM batch save for multiple records
   * Uses single INSERT statement with multiple VALUES
   */
  static async bulkInsertAvailableDays(
    manager: EntityManager | QueryRunner['manager'],
    storeId: number,
    days: number[],
  ): Promise<void> {
    if (!days || days.length === 0) {
      return;
    }

    // Build VALUES clause - each day is (storeId, day)
    const values = days.map((day, index) => {
      const baseIndex = index * 2;
      return `($${baseIndex + 1}, $${baseIndex + 2})`;
    }).join(', ');

    // Flatten parameters: [storeId, day1, storeId, day2, ...]
    const params = days.flatMap(day => [storeId, day]);

    const query = `
      INSERT INTO "store_available_day" ("storeId", "day")
      VALUES ${values}
    `;

    await manager.query(query, params);
  }

  /**
   * Bulk insert StoreConfigProductTimings entities
   * More efficient than ORM batch save for multiple records
   * Uses single INSERT statement with multiple VALUES
   */
  static async bulkInsertProductTimings(
    manager: EntityManager | QueryRunner['manager'],
    configId: number,
    timings: Array<{ name: string; start_time: string; end_time: string }>,
  ): Promise<void> {
    if (!timings || timings.length === 0) {
      return;
    }

    // Build VALUES clause with parameterized queries
    const valueClauses: string[] = [];
    const params: any[] = [];
    let paramIndex = 1;

    for (const timing of timings) {
      valueClauses.push(`($${paramIndex}, $${paramIndex + 1}, $${paramIndex + 2}, $${paramIndex + 3}, $${paramIndex + 4})`);
      params.push(configId, timing.name, timing.start_time, timing.end_time, true); // status is boolean, default true
      paramIndex += 5;
    }

    const query = `
      INSERT INTO "store_config_product_timings" ("configId", "name", "start_time", "end_time", "status")
      VALUES ${valueClauses.join(', ')}
    `;

    await manager.query(query, params);
  }
}

