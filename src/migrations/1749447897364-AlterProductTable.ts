import { MigrationInterface, QueryRunner } from 'typeorm';

export class AlterProductTable1749447897364 implements MigrationInterface {
  name = 'AlterProductTable1749447897364';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "product" DROP COLUMN "discount_value"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product" ADD "discount_value" integer NOT NULL DEFAULT '0'`,
    );
    await queryRunner.query(
      `ALTER TABLE "product" DROP COLUMN "gst_percentage"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product" ADD "gst_percentage" integer NOT NULL DEFAULT '0'`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "product" DROP COLUMN "gst_percentage"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product" ADD "gst_percentage" numeric(10,2) NOT NULL DEFAULT '0'`,
    );
    await queryRunner.query(
      `ALTER TABLE "product" DROP COLUMN "discount_value"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product" ADD "discount_value" numeric(10,2) NOT NULL DEFAULT '0'`,
    );
  }
}
