import { MigrationInterface, QueryRunner } from 'typeorm';

export class AlterProductTable1750845119787 implements MigrationInterface {
  name = 'AlterProductTable1750845119787';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "product" ALTER COLUMN "original_price" SET DEFAULT '0'`,
    );
    await queryRunner.query(
      `ALTER TABLE "product" ALTER COLUMN "price" SET DEFAULT '0'`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "product" ALTER COLUMN "price" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "product" ALTER COLUMN "original_price" DROP DEFAULT`,
    );
  }
}
