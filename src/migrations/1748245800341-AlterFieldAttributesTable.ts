import { MigrationInterface, QueryRunner } from 'typeorm';

export class AlterFieldAttributesTable1748245800341
  implements MigrationInterface
{
  name = 'AlterFieldAttributesTable1748245800341';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "field_attribute" ADD "categoryId" integer NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "field_attribute" ADD CONSTRAINT "FK_bbc7a2d1e0259cc3f1d6de0f0d7" FOREIGN KEY ("categoryId") REFERENCES "category"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "field_attribute" DROP CONSTRAINT "FK_bbc7a2d1e0259cc3f1d6de0f0d7"`,
    );
    await queryRunner.query(
      `ALTER TABLE "field_attribute" DROP COLUMN "categoryId"`,
    );
  }
}
