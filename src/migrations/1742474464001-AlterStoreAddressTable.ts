import { MigrationInterface, QueryRunner } from 'typeorm';

export class AlterStoreAddressTable1742474464001 implements MigrationInterface {
  name = 'AlterStoreAddressTable1742474464001';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "store_address" ALTER COLUMN "latitude" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "store_address" ALTER COLUMN "longitude" DROP NOT NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "store_address" ALTER COLUMN "longitude" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "store_address" ALTER COLUMN "latitude" SET NOT NULL`,
    );
  }
}
