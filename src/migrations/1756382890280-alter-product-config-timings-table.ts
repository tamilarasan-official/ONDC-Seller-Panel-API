import { MigrationInterface, QueryRunner } from 'typeorm';

export class AlterProductConfigTimingsTable1756382890280
  implements MigrationInterface
{
  name = 'AlterProductConfigTimingsTable1756382890280';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "product_config_timings" ("product_id" integer NOT NULL, "timing_id" integer NOT NULL, CONSTRAINT "PK_826994c87f97130fe306db6cfc9" PRIMARY KEY ("product_id", "timing_id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_703259a6773d7cfc42a5279491" ON "product_config_timings" ("product_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_9a9bd8208c4ccabb6fc0c4458d" ON "product_config_timings" ("timing_id") `,
    );
    await queryRunner.query(
      `ALTER TABLE "product_config_timings" ADD CONSTRAINT "FK_703259a6773d7cfc42a52794912" FOREIGN KEY ("product_id") REFERENCES "product"("id") ON DELETE CASCADE ON UPDATE CASCADE`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_config_timings" ADD CONSTRAINT "FK_9a9bd8208c4ccabb6fc0c4458d5" FOREIGN KEY ("timing_id") REFERENCES "store_config_product_timings"("id") ON DELETE CASCADE ON UPDATE CASCADE`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "product_config_timings" DROP CONSTRAINT "FK_9a9bd8208c4ccabb6fc0c4458d5"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_config_timings" DROP CONSTRAINT "FK_703259a6773d7cfc42a52794912"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_9a9bd8208c4ccabb6fc0c4458d"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_703259a6773d7cfc42a5279491"`,
    );
    await queryRunner.query(`DROP TABLE "product_config_timings"`);
  }
}
