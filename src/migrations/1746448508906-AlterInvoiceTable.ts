import { MigrationInterface, QueryRunner } from "typeorm";

export class AlterInvoiceTable1746448508906 implements MigrationInterface {
    name = 'AlterInvoiceTable1746448508906'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "invoice" ADD "cancel_reason_id" integer`);
        await queryRunner.query(`ALTER TABLE "invoice" ADD "return_reason_id" integer`);
        await queryRunner.query(`ALTER TABLE "invoice" ADD CONSTRAINT "FK_155074872e88a86644a6a749547" FOREIGN KEY ("cancel_reason_id") REFERENCES "order_cancel_reason"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "invoice" ADD CONSTRAINT "FK_99179198e9a88891e0735934615" FOREIGN KEY ("return_reason_id") REFERENCES "order_return_reason"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "invoice" DROP CONSTRAINT "FK_99179198e9a88891e0735934615"`);
        await queryRunner.query(`ALTER TABLE "invoice" DROP CONSTRAINT "FK_155074872e88a86644a6a749547"`);
        await queryRunner.query(`ALTER TABLE "invoice" DROP COLUMN "return_reason_id"`);
        await queryRunner.query(`ALTER TABLE "invoice" DROP COLUMN "cancel_reason_id"`);
    }

}
