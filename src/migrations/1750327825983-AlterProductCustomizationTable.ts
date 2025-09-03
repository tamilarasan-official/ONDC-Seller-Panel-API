import { MigrationInterface, QueryRunner } from 'typeorm';

export class AlterProductCustomizationTable1750327825983
  implements MigrationInterface
{
  name = 'AlterProductCustomizationTable1750327825983';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "product_customization" RENAME COLUMN "gst_price" TO "gst_percentage"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_customization" DROP COLUMN "gst_percentage"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_customization" ADD "gst_percentage" integer NOT NULL DEFAULT '0'`,
    );
    await queryRunner.query(
      `ALTER TABLE "store_address" ALTER COLUMN "latitude" TYPE numeric(9,6)`,
    );
    await queryRunner.query(
      `ALTER TABLE "store_address" ALTER COLUMN "longitude" TYPE numeric(9,6)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "store_address" ALTER COLUMN "longitude" TYPE numeric(11,8)`,
    );
    await queryRunner.query(
      `ALTER TABLE "store_address" ALTER COLUMN "latitude" TYPE numeric(10,8)`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_customization" DROP COLUMN "gst_percentage"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_customization" ADD "gst_percentage" numeric(10,2) NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_customization" RENAME COLUMN "gst_percentage" TO "gst_price"`,
    );
  }
}
