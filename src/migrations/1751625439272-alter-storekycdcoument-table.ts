import { MigrationInterface, QueryRunner } from "typeorm";

export class AlterStorekycdcoumentTable1751625439272 implements MigrationInterface {
    name = 'AlterStorekycdcoumentTable1751625439272'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "store_kyc_document" ADD "store_front_image" text`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "store_kyc_document" DROP COLUMN "store_front_image"`);
    }

}
