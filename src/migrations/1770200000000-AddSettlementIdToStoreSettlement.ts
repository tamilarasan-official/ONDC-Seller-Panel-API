import { MigrationInterface, QueryRunner } from "typeorm";

export class AddSettlementIdToStoreSettlement1770200000000 implements MigrationInterface {
    name = 'AddSettlementIdToStoreSettlement1770200000000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        // Check if settlement_id column exists
        const settlementIdExists = await queryRunner.hasColumn("store_settlement", "settlement_id");
        if (!settlementIdExists) {
            await queryRunner.query(`ALTER TABLE "store_settlement" ADD COLUMN "settlement_id" character varying(100)`);
            // Create unique index on settlement_id
            await queryRunner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_store_settlement_settlement_id" ON "store_settlement" ("settlement_id") WHERE "settlement_id" IS NOT NULL`);
        }
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        const settlementIdExists = await queryRunner.hasColumn("store_settlement", "settlement_id");
        if (settlementIdExists) {
            // Drop index first
            await queryRunner.query(`DROP INDEX IF EXISTS "IDX_store_settlement_settlement_id"`);
            // Then drop column
            await queryRunner.query(`ALTER TABLE "store_settlement" DROP COLUMN "settlement_id"`);
        }
    }
}



