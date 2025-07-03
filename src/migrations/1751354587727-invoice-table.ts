import { MigrationInterface, QueryRunner } from "typeorm";

export class InvoiceTable1751354587727 implements MigrationInterface {
    name = 'InvoiceTable1751354587727'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "invoice" ADD "tracking_id" character varying`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "invoice" DROP COLUMN "tracking_id"`);
    }

}
