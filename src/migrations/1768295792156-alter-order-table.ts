import { MigrationInterface, QueryRunner } from "typeorm";

export class AlterOrderTable1768295792156 implements MigrationInterface {
    name = 'AlterOrderTable1768295792156'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "order" ADD "platform_fee" numeric(10,2) NOT NULL DEFAULT '0'`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "order" DROP COLUMN "platform_fee"`);
    }

}
