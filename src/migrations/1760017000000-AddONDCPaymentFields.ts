import { MigrationInterface, QueryRunner } from "typeorm";

export class AddONDCPaymentFields1760017000000 implements MigrationInterface {
    name = 'AddONDCPaymentFields1760017000000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        // Add ONDC payment fields to order table
        await queryRunner.query(`ALTER TABLE "order" ADD "transaction_id" varchar(255)`);
        await queryRunner.query(`ALTER TABLE "order" ADD "transaction_amount" numeric(10,2)`);
        await queryRunner.query(`ALTER TABLE "order" ADD "currency" varchar(10)`);
        await queryRunner.query(`ALTER TABLE "order" ADD "collected_by" varchar(20)`);
        await queryRunner.query(`ALTER TABLE "order" ADD "buyer_app_settlement_config" jsonb`);

        // Add buyer app finder fee to order_settlement table
        await queryRunner.query(`ALTER TABLE "order_settlement" ADD "buyer_app_finder_fee" numeric(12,2) NOT NULL DEFAULT '0'`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        // Remove buyer app finder fee from order_settlement table
        await queryRunner.query(`ALTER TABLE "order_settlement" DROP COLUMN "buyer_app_finder_fee"`);

        // Remove ONDC payment fields from order table
        await queryRunner.query(`ALTER TABLE "order" DROP COLUMN "buyer_app_settlement_config"`);
        await queryRunner.query(`ALTER TABLE "order" DROP COLUMN "collected_by"`);
        await queryRunner.query(`ALTER TABLE "order" DROP COLUMN "currency"`);
        await queryRunner.query(`ALTER TABLE "order" DROP COLUMN "transaction_amount"`);
        await queryRunner.query(`ALTER TABLE "order" DROP COLUMN "transaction_id"`);
    }
}
