import { MigrationInterface, QueryRunner } from 'typeorm';

export class AlterStoreTableMakeColumnNullable1741868822463
  implements MigrationInterface
{
  name = 'AlterStoreTableMakeColumnNullable1741868822463';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "store" ALTER COLUMN "fssai_no" DROP NOT NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "store" ALTER COLUMN "fssai_no" SET NOT NULL`,
    );
  }
}
