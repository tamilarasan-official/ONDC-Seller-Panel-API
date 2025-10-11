import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateLocationsTable1742386618044 implements MigrationInterface {
  name = 'CreateLocationsTable1742386618044';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "location" ("id" SERIAL NOT NULL, "pincode" character varying(6) NOT NULL, "city" character varying(255) NOT NULL, "state" character varying(255) NOT NULL, "std_code" character varying(10) NOT NULL, CONSTRAINT "PK_876d7bdba03c72251ec4c2dc827" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_1cc4a0aea1936316ff1a3f361d" ON "location" ("pincode") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_ae9cc28fa716b66a5288c86a94" ON "location" ("city") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_aa9aace2256c010afe840f8948" ON "location" ("state") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_d02904cfaa5d43fe4283f4c1fb" ON "location" ("std_code") `,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX "public"."IDX_d02904cfaa5d43fe4283f4c1fb"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_aa9aace2256c010afe840f8948"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_ae9cc28fa716b66a5288c86a94"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_1cc4a0aea1936316ff1a3f361d"`,
    );
    await queryRunner.query(`DROP TABLE "location"`);
  }
}
