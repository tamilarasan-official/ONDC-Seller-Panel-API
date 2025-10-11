import { MigrationInterface, QueryRunner } from 'typeorm';

export class AlterStoreBankDetailTable1752660074272
  implements MigrationInterface
{
  name = 'AlterStoreBankDetailTable1752660074272';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "store_bank_detail" ALTER COLUMN "branch_name" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "store_bank_detail" ALTER COLUMN "address" DROP NOT NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "store_bank_detail" ALTER COLUMN "address" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "store_bank_detail" ALTER COLUMN "branch_name" SET NOT NULL`,
    );
  }
}
