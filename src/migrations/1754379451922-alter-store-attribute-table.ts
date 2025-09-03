import { MigrationInterface, QueryRunner } from 'typeorm';

export class AlterStoreAttributeTable1754379451922
  implements MigrationInterface
{
  name = 'AlterStoreAttributeTable1754379451922';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "attribute" ADD "storeId" integer`);
    await queryRunner.query(
      `ALTER TABLE "attribute" ADD CONSTRAINT "FK_8d8d79ecff53b5f517ad939294a" FOREIGN KEY ("storeId") REFERENCES "store"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "attribute" ALTER COLUMN "storeId" DROP NOT NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "attribute" DROP CONSTRAINT "FK_8d8d79ecff53b5f517ad939294a"`,
    );
    await queryRunner.query(`ALTER TABLE "attribute" DROP COLUMN "storeId"`);
    await queryRunner.query(
      `ALTER TABLE "attribute" ALTER COLUMN "storeId" SET NOT NULL`,
    );
  }
}
