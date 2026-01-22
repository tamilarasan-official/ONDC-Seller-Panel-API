import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddSettlementConstraintsAndIndexes1765189107001 implements MigrationInterface {
  name = 'AddSettlementConstraintsAndIndexes1765189107001';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Add index on store_settlement_detail for faster lookups
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_store_settlement_detail_order"
      ON "store_settlement_detail" ("orderId")
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_store_settlement_detail_settlement"
      ON "store_settlement_detail" ("settlementId")
    `);

    // Add index on order_settlement for faster lookups
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_order_settlement_order"
      ON "order_settlement" ("orderId")
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_order_settlement_status"
      ON "order_settlement" ("settlement_status")
    `);

    // Add index on store_settlement for status filtering
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_store_settlement_status"
      ON "store_settlement" ("settlement_status")
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_store_settlement_store"
      ON "store_settlement" ("storeId")
    `);

    // Note: Unique constraint for (settlement, order) already exists
    // from entity definition in StoreSettlementDetail
    // @Unique(['settlement', 'order'])

    console.log('✅ Settlement indexes added successfully');
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Remove indexes
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_store_settlement_store"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_store_settlement_status"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_order_settlement_status"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_order_settlement_order"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_store_settlement_detail_settlement"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_store_settlement_detail_order"`);

    console.log('✅ Settlement indexes removed successfully');
  }
}
