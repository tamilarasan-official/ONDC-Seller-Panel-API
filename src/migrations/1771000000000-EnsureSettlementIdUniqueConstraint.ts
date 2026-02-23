import { MigrationInterface, QueryRunner } from 'typeorm';

export class EnsureSettlementIdUniqueConstraint1771000000000 implements MigrationInterface {
  name = 'EnsureSettlementIdUniqueConstraint1771000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // 1. Ensure settlement_id column exists on store_settlement
    const hasSettlementId = await queryRunner.query(`
      SELECT column_name FROM information_schema.columns
      WHERE table_name = 'store_settlement' AND column_name = 'settlement_id'
    `);

    if (hasSettlementId.length === 0) {
      await queryRunner.query(`
        ALTER TABLE "store_settlement"
        ADD COLUMN "settlement_id" character varying(100)
      `);
      console.log('✅ Added settlement_id column to store_settlement');
    }

    // 2. Ensure unique constraint on settlement_id
    const existingUniqueConstraint = await queryRunner.query(`
      SELECT con.conname
      FROM pg_constraint con
      JOIN pg_class rel ON rel.oid = con.conrelid
      JOIN pg_attribute att ON att.attrelid = rel.oid AND att.attnum = ANY(con.conkey)
      WHERE rel.relname = 'store_settlement'
        AND att.attname = 'settlement_id'
        AND con.contype = 'u'
    `);

    if (existingUniqueConstraint.length === 0) {
      await queryRunner.query(`
        ALTER TABLE "store_settlement"
        ADD CONSTRAINT "UQ_store_settlement_settlement_id" UNIQUE ("settlement_id")
      `);
      console.log('✅ Added unique constraint on store_settlement.settlement_id');
    } else {
      console.log('ℹ️  Unique constraint on settlement_id already exists');
    }

    // 3. Ensure unique constraint on (settlementId, orderId) in store_settlement_detail
    const existingPairConstraint = await queryRunner.query(`
      SELECT con.conname
      FROM pg_constraint con
      JOIN pg_class rel ON rel.oid = con.conrelid
      WHERE rel.relname = 'store_settlement_detail'
        AND con.contype = 'u'
        AND array_length(con.conkey, 1) = 2
    `);

    if (existingPairConstraint.length === 0) {
      await queryRunner.query(`
        ALTER TABLE "store_settlement_detail"
        ADD CONSTRAINT "UQ_store_settlement_detail_settlement_order" UNIQUE ("settlementId", "orderId")
      `);
      console.log('✅ Added unique constraint on store_settlement_detail(settlementId, orderId)');
    } else {
      console.log('ℹ️  Unique constraint on (settlementId, orderId) already exists');
    }

    // 4. Add index on settlement_id for faster lookups
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_store_settlement_settlement_id"
      ON "store_settlement" ("settlement_id")
    `);
    console.log('✅ Settlement unique constraints and indexes ensured');
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_store_settlement_settlement_id"`);
    await queryRunner.query(`
      ALTER TABLE "store_settlement_detail"
      DROP CONSTRAINT IF EXISTS "UQ_store_settlement_detail_settlement_order"
    `);
    await queryRunner.query(`
      ALTER TABLE "store_settlement"
      DROP CONSTRAINT IF EXISTS "UQ_store_settlement_settlement_id"
    `);
    console.log('✅ Settlement unique constraints removed');
  }
}


