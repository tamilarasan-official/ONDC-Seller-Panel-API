import { MigrationInterface, QueryRunner } from "typeorm";

export class AlterStoresTable1745388633683 implements MigrationInterface {
    name = 'AlterStoresTable1745388633683'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "store" ADD "created_at" TIMESTAMP NOT NULL DEFAULT now()`);
        await queryRunner.query(`ALTER TABLE "store" ADD "updated_at" TIMESTAMP NOT NULL DEFAULT now()`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "store" DROP COLUMN "updated_at"`);
        await queryRunner.query(`ALTER TABLE "store" DROP COLUMN "created_at"`);
    }

}
