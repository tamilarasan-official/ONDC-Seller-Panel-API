import { MigrationInterface, QueryRunner } from "typeorm";

export class AlterStoreAddressTable1751871689975 implements MigrationInterface {
    name = 'AlterStoreAddressTable1751871689975'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "store_address" ADD "alternate_phone_number" character varying(20)`);
        await queryRunner.query(`ALTER TABLE "store_address" ADD "alternate_email" character varying(255)`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "store_address" DROP COLUMN "alternate_email"`);
        await queryRunner.query(`ALTER TABLE "store_address" DROP COLUMN "alternate_phone_number"`);
    }

}
