import { MigrationInterface, QueryRunner } from 'typeorm';

export class AlterCustomizationCategoryConfigTable1747141915682
  implements MigrationInterface
{
  name = 'AlterCustomizationCategoryConfigTable1747141915682';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "customization_category_config" DROP COLUMN "field_type"`,
    );
    await queryRunner.query(
      `ALTER TABLE "customization_category_config" ADD "field_type" integer NOT NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "customization_category_config" DROP COLUMN "field_type"`,
    );
    await queryRunner.query(
      `ALTER TABLE "customization_category_config" ADD "field_type" character varying(255) NOT NULL`,
    );
  }
}
