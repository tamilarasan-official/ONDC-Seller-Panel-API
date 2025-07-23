import { MigrationInterface, QueryRunner } from "typeorm";

export class AlterProductTables1748591810645 implements MigrationInterface {
    name = 'AlterProductTables1748591810645'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "product" ADD "brand" character varying(255)`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "product" DROP COLUMN "brand"`);
    }

}
