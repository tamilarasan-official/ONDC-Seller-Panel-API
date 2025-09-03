import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateProductCategoryAttributeTable1750745174938
  implements MigrationInterface
{
  name = 'CreateProductCategoryAttributeTable1750745174938';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "product_category_attribute" ("id" SERIAL NOT NULL, "productCategoryId" integer, "attributeId" integer, CONSTRAINT "PK_4b82fb3ff49209b417aaa3ff23c" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_category_attribute" ADD CONSTRAINT "FK_629285753982a3e66feee127c74" FOREIGN KEY ("productCategoryId") REFERENCES "product_category"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_category_attribute" ADD CONSTRAINT "FK_6100bbb0f771f37bca05e01a625" FOREIGN KEY ("attributeId") REFERENCES "attribute"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "product_category_attribute" DROP CONSTRAINT "FK_6100bbb0f771f37bca05e01a625"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_category_attribute" DROP CONSTRAINT "FK_629285753982a3e66feee127c74"`,
    );
    await queryRunner.query(`DROP TABLE "product_category_attribute"`);
  }
}
