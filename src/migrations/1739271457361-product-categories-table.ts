import { MigrationInterface, QueryRunner } from 'typeorm';

export class ProductCategoriesTable1739271457361 implements MigrationInterface {
  name = 'ProductCategoriesTable1739271457361';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "product_category" ("id" SERIAL NOT NULL, "name" character varying(255) NOT NULL, "description" character varying(255), "icon" character varying(255), "status" boolean NOT NULL DEFAULT false, "categoryId" integer, "parentCategoryId" integer, CONSTRAINT "PK_0dce9bc93c2d2c399982d04bef1" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_category" ADD CONSTRAINT "FK_559e1bc4d01ef1e56d75117ab9c" FOREIGN KEY ("categoryId") REFERENCES "category"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_category" ADD CONSTRAINT "FK_a38ad62c794b2585da78c423e85" FOREIGN KEY ("parentCategoryId") REFERENCES "product_category"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "product_category" DROP CONSTRAINT "FK_a38ad62c794b2585da78c423e85"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_category" DROP CONSTRAINT "FK_559e1bc4d01ef1e56d75117ab9c"`,
    );
    await queryRunner.query(`DROP TABLE "product_category"`);
  }
}
