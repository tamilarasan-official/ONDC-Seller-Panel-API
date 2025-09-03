import { MigrationInterface, QueryRunner } from 'typeorm';

export class AlterProductVariantTable1748430016146
  implements MigrationInterface
{
  name = 'AlterProductVariantTable1748430016146';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "product_variant" RENAME COLUMN "sale_price" TO "original_price"`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "product_variant" RENAME COLUMN "original_price" TO "sale_price"`,
    );
  }
}
