import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddStoreTagsField1761562199068 implements MigrationInterface {
  name = 'AddStoreTagsField1761562199068';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Add store_tags column as a text array
    await queryRunner.query(
      `ALTER TABLE "store" ADD COLUMN IF NOT EXISTS "store_tags" text[]`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Remove store_tags column
    await queryRunner.query(`ALTER TABLE "store" DROP COLUMN IF EXISTS "store_tags"`);
  }
}
