import { MigrationInterface, QueryRunner } from 'typeorm';

export class MakeProductVariantProductIdNotNull1764696532672
  implements MigrationInterface
{
  name = 'MakeProductVariantProductIdNotNull1764696532672';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Step 1: Delete orphaned variants with NULL productId
    // These variants cannot exist without a product reference
    await queryRunner.query(
      `DELETE FROM "product_variant" WHERE "productId" IS NULL`,
    );

    // Step 2: Drop existing index if it exists (to avoid conflicts)
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_product_variant_productId"`,
    );

    // Step 3: Set productId column to NOT NULL
    // This enforces data integrity at the database level
    await queryRunner.query(
      `ALTER TABLE "product_variant" ALTER COLUMN "productId" SET NOT NULL`,
    );

    // Step 4: Create index on productId for better query performance
    // Foreign key columns benefit significantly from indexes
    await queryRunner.query(
      `CREATE INDEX "IDX_product_variant_productId" ON "product_variant" ("productId")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Drop the index
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_product_variant_productId"`,
    );

    // Make productId nullable again (revert the constraint)
    await queryRunner.query(
      `ALTER TABLE "product_variant" ALTER COLUMN "productId" DROP NOT NULL`,
    );
  }
}

