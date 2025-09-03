import { MigrationInterface, QueryRunner } from 'typeorm';

export class AlterAllTableIndexing1746755030700 implements MigrationInterface {
  name = 'AlterAllTableIndexing1746755030700';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "product" DROP CONSTRAINT "FK_67357b5105a02f92d4987c1b346"`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_5a051a67824f19775941bbb572" ON "field_attribute" ("status") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_350fb4f7eb87e4c7d35c97a982" ON "attribute" ("name") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_1d2554c1d583abf751aed82c6c" ON "variant" ("name") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_22cc43e9a74d7498546e9a63e7" ON "product" ("name") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_23c05c292c439d77b0de816b50" ON "category" ("name") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_ac1455877a69957f7466d5dc78" ON "customer" ("name") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_66df34da7fb037e24fc7fee642" ON "store" ("name") `,
    );
    await queryRunner.query(
      `ALTER TABLE "product" ADD CONSTRAINT "FK_67357b5105a02f92d4987c1b346" FOREIGN KEY ("product_categorized_detail_id") REFERENCES "product_categorized_detail"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "product" DROP CONSTRAINT "FK_67357b5105a02f92d4987c1b346"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_66df34da7fb037e24fc7fee642"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_ac1455877a69957f7466d5dc78"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_23c05c292c439d77b0de816b50"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_22cc43e9a74d7498546e9a63e7"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_1d2554c1d583abf751aed82c6c"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_350fb4f7eb87e4c7d35c97a982"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_5a051a67824f19775941bbb572"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product" ADD CONSTRAINT "FK_67357b5105a02f92d4987c1b346" FOREIGN KEY ("product_categorized_detail_id") REFERENCES "product_categorized_detail"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
  }
}
