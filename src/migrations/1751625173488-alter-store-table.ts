import { MigrationInterface, QueryRunner } from 'typeorm';

export class AlterStoreTable1751625173488 implements MigrationInterface {
  name = 'AlterStoreTable1751625173488';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "store" ADD "store_type" character varying(255)`,
    );
    await queryRunner.query(
      `ALTER TABLE "store" ADD "location_type" character varying(255)`,
    );
    await queryRunner.query(
      `ALTER TABLE "store" ADD "aadhar_no" character varying(255)`,
    );
    await queryRunner.query(
      `ALTER TABLE "user" ADD "gst" boolean NOT NULL DEFAULT false`,
    );
    await queryRunner.query(
      `ALTER TABLE "user" ADD "gst_no" character varying(255)`,
    );
    await queryRunner.query(
      `ALTER TABLE "store_kyc_document" ADD "store_front_image" text`,
    );
    await queryRunner.query(
      `ALTER TABLE "store_address" ADD "owner_name" character varying`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "user" DROP COLUMN "gst_no"`);
    await queryRunner.query(`ALTER TABLE "user" DROP COLUMN "gst"`);
    await queryRunner.query(`ALTER TABLE "store" DROP COLUMN "aadhar_no"`);
    await queryRunner.query(`ALTER TABLE "store" DROP COLUMN "location_type"`);
    await queryRunner.query(`ALTER TABLE "store" DROP COLUMN "store_type"`);
    await queryRunner.query(
      `ALTER TABLE "store_kyc_document" DROP COLUMN "store_front_image"`,
    );
    await queryRunner.query(
      `ALTER TABLE "store_address" DROP COLUMN "owner_name"`,
    );
  }
}
