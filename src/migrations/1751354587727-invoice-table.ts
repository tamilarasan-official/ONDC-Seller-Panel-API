import { MigrationInterface, QueryRunner } from "typeorm";

export class InvoiceTable1751354587727 implements MigrationInterface {
    name = 'InvoiceTable1751354587727'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "invoice" ADD "tracking_id" character varying`);
        await queryRunner.query(`ALTER TABLE "product" ALTER COLUMN "weight" SET NOT NULL`);
        await queryRunner.query(`ALTER TABLE "product" ALTER COLUMN "weight" SET DEFAULT '0'`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "product" ALTER COLUMN "weight" DROP DEFAULT`);
        await queryRunner.query(`ALTER TABLE "product" ALTER COLUMN "weight" DROP NOT NULL`);
        await queryRunner.query(`ALTER TABLE "invoice" DROP COLUMN "tracking_id"`);
    }

}
