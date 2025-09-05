import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateCategoryAttributesTable1741937937013
  implements MigrationInterface
{
  name = 'CreateCategoryAttributesTable1741937937013';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "category_attribute" ("id" SERIAL NOT NULL, "categoryId" integer, "attributeId" integer, CONSTRAINT "PK_e71950e2873d76c1fdb37b75b1b" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(`ALTER TABLE "category" ADD "description" text`);
    await queryRunner.query(
      `ALTER TABLE "category_attribute" ADD CONSTRAINT "FK_6ae9fd1960af2eb3b290036c1c8" FOREIGN KEY ("categoryId") REFERENCES "category"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "category_attribute" ADD CONSTRAINT "FK_02d2d1bd2127e4d54302549fefd" FOREIGN KEY ("attributeId") REFERENCES "attribute"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "category_attribute" DROP CONSTRAINT "FK_02d2d1bd2127e4d54302549fefd"`,
    );
    await queryRunner.query(
      `ALTER TABLE "category_attribute" DROP CONSTRAINT "FK_6ae9fd1960af2eb3b290036c1c8"`,
    );
    await queryRunner.query(`ALTER TABLE "category" DROP COLUMN "description"`);
    await queryRunner.query(`DROP TABLE "category_attribute"`);
  }
}
