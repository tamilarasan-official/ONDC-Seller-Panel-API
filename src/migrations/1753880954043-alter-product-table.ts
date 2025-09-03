import { MigrationInterface, QueryRunner } from 'typeorm';

export class AlterProductTable1753880954043 implements MigrationInterface {
  name = 'AlterProductTable1753880954043';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "product" ALTER COLUMN "weight" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "product" ALTER COLUMN "weight" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "product" ALTER COLUMN "weight_uom" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "product" ALTER COLUMN "weight_uom" DROP DEFAULT`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "product" ALTER COLUMN "weight_uom" SET DEFAULT 'kg'`,
    );
    await queryRunner.query(
      `ALTER TABLE "product" ALTER COLUMN "weight_uom" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "product" ALTER COLUMN "weight" SET DEFAULT '0'`,
    );
    await queryRunner.query(
      `ALTER TABLE "product" ALTER COLUMN "weight" SET NOT NULL`,
    );
  }
}
