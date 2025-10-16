import { MigrationInterface, QueryRunner } from "typeorm";

export class RemoveSettlementFieldsOnly1760553720000 implements MigrationInterface {
    name = 'RemoveSettlementFieldsOnly1760553720000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        // Remove the unused settlement fields that were added but are no longer needed
        await queryRunner.query(`ALTER TABLE "order_settlement" DROP COLUMN IF EXISTS "seller_commission"`);
        await queryRunner.query(`ALTER TABLE "order_settlement" DROP COLUMN IF EXISTS "commission_gst"`);
        await queryRunner.query(`ALTER TABLE "order_settlement" DROP COLUMN IF EXISTS "buyer_app_finder_fee"`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        // Add back the fields if needed to rollback
        await queryRunner.query(`ALTER TABLE "order_settlement" ADD COLUMN "seller_commission" numeric(12,2) DEFAULT 0.00`);
        await queryRunner.query(`ALTER TABLE "order_settlement" ADD COLUMN "commission_gst" numeric(12,2) DEFAULT 0.00`);
        await queryRunner.query(`ALTER TABLE "order_settlement" ADD COLUMN "buyer_app_finder_fee" numeric(12,2) DEFAULT 0.00`);
    }
}
