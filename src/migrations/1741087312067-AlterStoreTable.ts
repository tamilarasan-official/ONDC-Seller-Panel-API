import { MigrationInterface, QueryRunner } from "typeorm";

export class AlterStoreTable1741087312067 implements MigrationInterface {
    name = 'AlterStoreTable1741087312067'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "store" ADD "website" character varying(255)`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "store" DROP COLUMN "website"`);
    }

}
