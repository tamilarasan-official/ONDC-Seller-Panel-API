import { MigrationInterface, QueryRunner } from "typeorm";

export class AlterStoresTable1754888854773 implements MigrationInterface {
    name = 'AlterStoresTable1754888854773'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "store" ADD "created_by" integer`);
        await queryRunner.query(`ALTER TABLE "store" ADD "updated_by" integer`);
        await queryRunner.query(`ALTER TABLE "product" ADD "created_by" integer`);
        await queryRunner.query(`ALTER TABLE "product" ADD "updated_by" integer`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "store" DROP COLUMN "updated_by"`);
        await queryRunner.query(`ALTER TABLE "store" DROP COLUMN "created_by"`);
        await queryRunner.query(`ALTER TABLE "product" DROP COLUMN "updated_by"`);
        await queryRunner.query(`ALTER TABLE "product" DROP COLUMN "created_by"`);
    }

}
