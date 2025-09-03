import { MigrationInterface, QueryRunner } from 'typeorm';

export class StoreAddressTable1752235828722 implements MigrationInterface {
  name = 'StoreAddressTable1752235828722';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "store" ALTER COLUMN "gst_no" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "store_address" ADD "alternate_phone_number" character varying(20)`,
    );
    await queryRunner.query(
      `ALTER TABLE "store_address" ADD "alternate_email" character varying(255)`,
    );
    await queryRunner.query(
      `ALTER TABLE "store_address" ADD "owner_phone_number" character varying(20)`,
    );
    await queryRunner.query(
      `ALTER TABLE "store_address" ADD "owner_email" character varying(255)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "store" ALTER COLUMN "gst_no" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "store_address" DROP COLUMN "alternate_email"`,
    );
    await queryRunner.query(
      `ALTER TABLE "store_address" DROP COLUMN "alternate_phone_number"`,
    );
    await queryRunner.query(
      `ALTER TABLE "store_address" DROP COLUMN "owner_email"`,
    );
    await queryRunner.query(
      `ALTER TABLE "store_address" DROP COLUMN "owner_phone_number"`,
    );
  }
}
