import { MigrationInterface, QueryRunner } from "typeorm";

export class AlterStoreTable1751625173488 implements MigrationInterface {
    name = 'AlterStoreTable1751625173488'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "invoice" DROP COLUMN "tracking_id"`);
        await queryRunner.query(`ALTER TABLE "store" ADD "store_type" character varying(255)`);
        await queryRunner.query(`ALTER TABLE "store" ADD "location_type" character varying(255)`);
        await queryRunner.query(`ALTER TABLE "store" ADD "aadhar_no" character varying(255)`);
        await queryRunner.query(`ALTER TABLE "user" ADD "gst" boolean NOT NULL DEFAULT false`);
        await queryRunner.query(`ALTER TABLE "user" ADD "gst_no" character varying(255)`);
        await queryRunner.query(`ALTER TABLE "product" ALTER COLUMN "weight" SET NOT NULL`);
        await queryRunner.query(`ALTER TABLE "product" ALTER COLUMN "weight" SET DEFAULT '0'`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "product" ALTER COLUMN "weight" DROP DEFAULT`);
        await queryRunner.query(`ALTER TABLE "product" ALTER COLUMN "weight" DROP NOT NULL`);
        await queryRunner.query(`ALTER TABLE "user" DROP COLUMN "gst_no"`);
        await queryRunner.query(`ALTER TABLE "user" DROP COLUMN "gst"`);
        await queryRunner.query(`ALTER TABLE "store" DROP COLUMN "aadhar_no"`);
        await queryRunner.query(`ALTER TABLE "store" DROP COLUMN "location_type"`);
        await queryRunner.query(`ALTER TABLE "store" DROP COLUMN "store_type"`);
        await queryRunner.query(`ALTER TABLE "invoice" ADD "tracking_id" character varying`);
    }

}
