import { MigrationInterface, QueryRunner } from 'typeorm';

export class AlterCustomizationCategoryTable1747132568000
  implements MigrationInterface
{
  name = 'AlterCustomizationCategoryTable1747132568000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "customization_category" DROP CONSTRAINT "FK_3c2eb3257ae7f63f173252424e1"`,
    );
    await queryRunner.query(
      `ALTER TABLE "customization_category" RENAME COLUMN "cust_cat_config_id" TO "customization_category_config_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "customization_category_config" ADD "customization_category_id" integer`,
    );
    await queryRunner.query(
      `ALTER TABLE "customization_category_config" ADD CONSTRAINT "UQ_a112d27af97a37778356c64f2a3" UNIQUE ("customization_category_id")`,
    );
    await queryRunner.query(
      `ALTER TABLE "customization_category_config" ADD CONSTRAINT "FK_a112d27af97a37778356c64f2a3" FOREIGN KEY ("customization_category_id") REFERENCES "customization_category"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "customization_category" ADD CONSTRAINT "FK_f364b360a8c1c7fcf4bca3a4761" FOREIGN KEY ("customization_category_config_id") REFERENCES "customization_category_config"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "customization_category" DROP CONSTRAINT "FK_f364b360a8c1c7fcf4bca3a4761"`,
    );
    await queryRunner.query(
      `ALTER TABLE "customization_category_config" DROP CONSTRAINT "FK_a112d27af97a37778356c64f2a3"`,
    );
    await queryRunner.query(
      `ALTER TABLE "customization_category_config" DROP CONSTRAINT "UQ_a112d27af97a37778356c64f2a3"`,
    );
    await queryRunner.query(
      `ALTER TABLE "customization_category_config" DROP COLUMN "customization_category_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "customization_category" RENAME COLUMN "customization_category_config_id" TO "cust_cat_config_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "customization_category" ADD CONSTRAINT "FK_3c2eb3257ae7f63f173252424e1" FOREIGN KEY ("cust_cat_config_id") REFERENCES "customization_category_config"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
  }
}
