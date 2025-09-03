import { MigrationInterface, QueryRunner } from 'typeorm';

export class AlterCustomizationCategoryTable1747134530591
  implements MigrationInterface
{
  name = 'AlterCustomizationCategoryTable1747134530591';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "customization_category_config" DROP CONSTRAINT "FK_a112d27af97a37778356c64f2a3"`,
    );
    await queryRunner.query(
      `ALTER TABLE "customization_category_config" ADD CONSTRAINT "FK_a112d27af97a37778356c64f2a3" FOREIGN KEY ("customization_category_id") REFERENCES "customization_category"("id") ON DELETE CASCADE ON UPDATE CASCADE`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "customization_category_config" DROP CONSTRAINT "FK_a112d27af97a37778356c64f2a3"`,
    );
    await queryRunner.query(
      `ALTER TABLE "customization_category_config" ADD CONSTRAINT "FK_a112d27af97a37778356c64f2a3" FOREIGN KEY ("customization_category_id") REFERENCES "customization_category"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }
}
