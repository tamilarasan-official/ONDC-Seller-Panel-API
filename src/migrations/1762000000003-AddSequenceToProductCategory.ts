import { MigrationInterface, QueryRunner, TableColumn } from 'typeorm';

export class AddSequenceToProductCategory1762000000003 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "product_category" ADD COLUMN IF NOT EXISTS "sequence" integer NOT NULL DEFAULT 0`,
    );
    
    // Update existing records to have a sequence based on their id
    await queryRunner.query(
      `UPDATE "product_category" SET "sequence" = "id" WHERE "sequence" = 0`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "product_category" DROP COLUMN IF EXISTS "sequence"`,
    );
  }
}

