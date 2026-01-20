import { MigrationInterface, QueryRunner } from "typeorm";

export class AlterInvoiceTable1768813615594 implements MigrationInterface {
    name = 'AlterInvoiceTable1768813615594'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TYPE "public"."invoice_payment_status_enum" AS ENUM('pending', 'paid', 'refunded', 'partially_refunded')`);
        await queryRunner.query(`ALTER TABLE "invoice" ADD "payment_status" "public"."invoice_payment_status_enum" NOT NULL DEFAULT 'pending'`);
        await queryRunner.query(`ALTER TABLE "invoice" ADD "refund_details" jsonb`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "invoice" DROP COLUMN "refund_details"`);
        await queryRunner.query(`ALTER TABLE "invoice" DROP COLUMN "payment_status"`);
        await queryRunner.query(`DROP TYPE "public"."invoice_payment_status_enum"`);
    }

}
