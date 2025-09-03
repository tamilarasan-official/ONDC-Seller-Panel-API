import { MigrationInterface, QueryRunner } from 'typeorm';

export class AlterProductsTable1744004163215 implements MigrationInterface {
  name = 'AlterProductsTable1744004163215';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "product" ADD "stock_quantity" integer NOT NULL DEFAULT '0'`,
    );
    await queryRunner.query(`ALTER TABLE "product" ADD "custom_fields" jsonb`);
    await queryRunner.query(
      `ALTER TABLE "product" ADD "meta_title" character varying(255)`,
    );
    await queryRunner.query(
      `ALTER TABLE "product" ADD "meta_description" text`,
    );
    await queryRunner.query(
      `ALTER TABLE "product" ADD "meta_image" character varying(255)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "product" DROP COLUMN "meta_image"`);
    await queryRunner.query(
      `ALTER TABLE "product" DROP COLUMN "meta_description"`,
    );
    await queryRunner.query(`ALTER TABLE "product" DROP COLUMN "meta_title"`);
    await queryRunner.query(
      `ALTER TABLE "product" DROP COLUMN "custom_fields"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product" DROP COLUMN "stock_quantity"`,
    );
  }
}
