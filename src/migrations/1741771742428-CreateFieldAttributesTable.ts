import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateFieldAttributesTable1741771742428
  implements MigrationInterface
{
  name = 'CreateFieldAttributesTable1741771742428';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "field_attribute" ("id" SERIAL NOT NULL, "field_name" character varying(50) NOT NULL, "field_key" character varying(50) NOT NULL, "type" integer NOT NULL, "options" json, "is_mandatory" boolean NOT NULL DEFAULT true, "status" boolean NOT NULL DEFAULT true, "productCategoryId" integer, CONSTRAINT "PK_8c733741591f0fac5146e873056" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `ALTER TABLE "field_attribute" ADD CONSTRAINT "FK_d6f059ebdbec01228ee94166304" FOREIGN KEY ("productCategoryId") REFERENCES "product_category"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "field_attribute" DROP CONSTRAINT "FK_d6f059ebdbec01228ee94166304"`,
    );
    await queryRunner.query(`DROP TABLE "field_attribute"`);
  }
}
