import { MigrationInterface, QueryRunner } from "typeorm";

export class AlterStoreaddressTable1751626901309 implements MigrationInterface {
    name = 'AlterStoreaddressTable1751626901309'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "store_address" ADD "owner_name" character varying(255)`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "store_address" DROP COLUMN "owner_name"`);
    }

}
