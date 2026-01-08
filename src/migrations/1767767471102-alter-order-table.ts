import { MigrationInterface, QueryRunner } from "typeorm";

export class AlterOrderTable1767767471102 implements MigrationInterface {
    name = 'AlterOrderTable1767767471102'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "order" ADD "delivery_fee_tax" numeric(10,2) NOT NULL DEFAULT '0'`);
        await queryRunner.query(`ALTER TABLE "order" ADD "platform_fee_tax" numeric(10,2) NOT NULL DEFAULT '0'`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "order" DROP COLUMN "platform_fee_tax"`);
        await queryRunner.query(`ALTER TABLE "order" DROP COLUMN "delivery_fee_tax"`);
    }

}
