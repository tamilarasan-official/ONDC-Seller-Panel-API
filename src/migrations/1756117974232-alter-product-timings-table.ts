import { MigrationInterface, QueryRunner } from "typeorm";

export class AlterProductTimingsTable1756117974232 implements MigrationInterface {
    name = 'AlterProductTimingsTable1756117974232'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "product_config_timings" DROP CONSTRAINT "FK_9a9bd8208c4ccabb6fc0c4458d5"`);
        await queryRunner.query(`ALTER TABLE "product_config_timings" DROP CONSTRAINT "FK_703259a6773d7cfc42a52794912"`);
        await queryRunner.query(`ALTER TABLE "product_config_timings" DROP CONSTRAINT "PK_4f1880c041e412ca491ac700fb0"`);
        await queryRunner.query(`ALTER TABLE "product_config_timings" DROP COLUMN "id"`);
        await queryRunner.query(`ALTER TABLE "product_config_timings" ADD CONSTRAINT "PK_826994c87f97130fe306db6cfc9" PRIMARY KEY ("product_id", "timing_id")`);
        await queryRunner.query(`ALTER TABLE "product_config_timings" ALTER COLUMN "product_id" SET NOT NULL`);
        await queryRunner.query(`ALTER TABLE "product_config_timings" ALTER COLUMN "timing_id" SET NOT NULL`);
        await queryRunner.query(`CREATE INDEX "IDX_703259a6773d7cfc42a5279491" ON "product_config_timings" ("product_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_9a9bd8208c4ccabb6fc0c4458d" ON "product_config_timings" ("timing_id") `);
        await queryRunner.query(`ALTER TABLE "product_config_timings" ADD CONSTRAINT "FK_703259a6773d7cfc42a52794912" FOREIGN KEY ("product_id") REFERENCES "product"("id") ON DELETE CASCADE ON UPDATE CASCADE`);
        await queryRunner.query(`ALTER TABLE "product_config_timings" ADD CONSTRAINT "FK_9a9bd8208c4ccabb6fc0c4458d5" FOREIGN KEY ("timing_id") REFERENCES "store_config_product_timings"("id") ON DELETE CASCADE ON UPDATE CASCADE`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "product_config_timings" DROP CONSTRAINT "FK_9a9bd8208c4ccabb6fc0c4458d5"`);
        await queryRunner.query(`ALTER TABLE "product_config_timings" DROP CONSTRAINT "FK_703259a6773d7cfc42a52794912"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_9a9bd8208c4ccabb6fc0c4458d"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_703259a6773d7cfc42a5279491"`);
        await queryRunner.query(`ALTER TABLE "product_config_timings" ALTER COLUMN "timing_id" DROP NOT NULL`);
        await queryRunner.query(`ALTER TABLE "product_config_timings" ALTER COLUMN "product_id" DROP NOT NULL`);
        await queryRunner.query(`ALTER TABLE "product_config_timings" DROP CONSTRAINT "PK_826994c87f97130fe306db6cfc9"`);
        await queryRunner.query(`ALTER TABLE "product_config_timings" ADD "id" SERIAL NOT NULL`);
        await queryRunner.query(`ALTER TABLE "product_config_timings" ADD CONSTRAINT "PK_4f1880c041e412ca491ac700fb0" PRIMARY KEY ("id")`);
        await queryRunner.query(`ALTER TABLE "product_config_timings" ADD CONSTRAINT "FK_703259a6773d7cfc42a52794912" FOREIGN KEY ("product_id") REFERENCES "product"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "product_config_timings" ADD CONSTRAINT "FK_9a9bd8208c4ccabb6fc0c4458d5" FOREIGN KEY ("timing_id") REFERENCES "store_config_product_timings"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    }

}
