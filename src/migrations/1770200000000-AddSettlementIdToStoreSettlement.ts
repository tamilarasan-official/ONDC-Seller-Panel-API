import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddSettlementIdToStoreSettlement1770200000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // Step 1: Add settlement_id column if it doesn't exist
    await queryRunner.query(`
      ALTER TABLE "store_settlement" 
      ADD COLUMN IF NOT EXISTS "settlement_id" VARCHAR(100)
    `);

    // Step 2: Backfill existing records with settlement_id
    // Format: {ORG_CODE}-{YYYYMMDD}-{SEQ}
    // Use a CTE to generate unique IDs
    await queryRunner.query(`
      WITH numbered_settlements AS (
        SELECT 
          ss.id,
          UPPER(COALESCE(s.organization_code, 'DEFAULT')) || '-' || 
          TO_CHAR(ss.created_at AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Kolkata', 'YYYYMMDD') || '-' || 
          LPAD(
            ROW_NUMBER() OVER (
              PARTITION BY s.organization_code, DATE(ss.created_at AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Kolkata') 
              ORDER BY ss.id
            )::TEXT, 
            3, 
            '0'
          ) as new_settlement_id
        FROM "store_settlement" ss
        INNER JOIN "store" s ON s.id = ss."storeId"
        WHERE ss."settlement_id" IS NULL
      )
      UPDATE "store_settlement" ss
      SET "settlement_id" = ns.new_settlement_id
      FROM numbered_settlements ns
      WHERE ss.id = ns.id
    `);

    // Step 3: Create unique index after backfill
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "IDX_store_settlement_settlement_id" 
      ON "store_settlement" ("settlement_id") 
      WHERE "settlement_id" IS NOT NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Drop index
    await queryRunner.query(`
      DROP INDEX IF EXISTS "IDX_store_settlement_settlement_id"
    `);

    // Remove column
    await queryRunner.query(`
      ALTER TABLE "store_settlement" 
      DROP COLUMN IF EXISTS "settlement_id"
    `);
  }
}








