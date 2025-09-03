import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateAttributeVariantTables1739882671674
  implements MigrationInterface
{
  name = 'CreateAttributeVariantTables1739882671674';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "attribute" ("id" SERIAL NOT NULL, "name" character varying(255) NOT NULL, "display_name" character varying(255) NOT NULL, "type" integer NOT NULL, "status" boolean NOT NULL DEFAULT false, CONSTRAINT "PK_b13fb7c5c9e9dff62b60e0de729" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "variant" ("id" SERIAL NOT NULL, "name" character varying(255) NOT NULL, "attributeId" integer, CONSTRAINT "PK_f8043a8a34fa021a727a4718470" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `ALTER TABLE "variant" ADD CONSTRAINT "FK_08c78ca8132c5c5e4d08ac76a9c" FOREIGN KEY ("attributeId") REFERENCES "attribute"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "variant" DROP CONSTRAINT "FK_08c78ca8132c5c5e4d08ac76a9c"`,
    );
    await queryRunner.query(`DROP TABLE "variant"`);
    await queryRunner.query(`DROP TABLE "attribute"`);
  }
}
