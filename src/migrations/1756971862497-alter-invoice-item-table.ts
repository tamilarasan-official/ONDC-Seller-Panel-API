import { MigrationInterface, QueryRunner } from "typeorm";

export class AlterInvoiceItemTable1756971862497 implements MigrationInterface {
    name = 'AlterInvoiceItemTable1756971862497'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "invoice_item" ADD "return_window" integer NOT NULL DEFAULT '0'`);
        await queryRunner.query(`ALTER TABLE "invoice_item" ADD "is_returnable" boolean NOT NULL DEFAULT false`);
        await queryRunner.query(`ALTER TABLE "invoice_item" ADD "is_cancellable" boolean NOT NULL DEFAULT false`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "invoice_item" DROP COLUMN "is_cancellable"`);
        await queryRunner.query(`ALTER TABLE "invoice_item" DROP COLUMN "is_returnable"`);
        await queryRunner.query(`ALTER TABLE "invoice_item" DROP COLUMN "return_window"`);
    }

}
