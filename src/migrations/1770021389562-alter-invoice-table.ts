import { MigrationInterface, QueryRunner } from "typeorm";

export class AlterInvoiceTable1770021389562 implements MigrationInterface {
    name = 'AlterInvoiceTable1770021389562'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "invoice" ADD "cancel_reason_text" character varying(255)`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "invoice" DROP COLUMN "cancel_reason_text"`);
    }

}
