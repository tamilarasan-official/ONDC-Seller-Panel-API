import { MigrationInterface, QueryRunner } from "typeorm";

export class AlterProductConfigTimingsTable1755866193779 implements MigrationInterface {
    name = 'AlterProductConfigTimingsTable1755866193779'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "product_config_timings" ("id" SERIAL NOT NULL, "product_id" integer, "timing_id" integer, CONSTRAINT "PK_4f1880c041e412ca491ac700fb0" PRIMARY KEY ("id"))`);
        await queryRunner.query(`ALTER TABLE "product_config_timings" ADD CONSTRAINT "FK_703259a6773d7cfc42a52794912" FOREIGN KEY ("product_id") REFERENCES "product"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "product_config_timings" ADD CONSTRAINT "FK_9a9bd8208c4ccabb6fc0c4458d5" FOREIGN KEY ("timing_id") REFERENCES "store_config_product_timings"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "product_config_timings" DROP CONSTRAINT "FK_9a9bd8208c4ccabb6fc0c4458d5"`);
        await queryRunner.query(`ALTER TABLE "product_config_timings" DROP CONSTRAINT "FK_703259a6773d7cfc42a52794912"`);
        await queryRunner.query(`DROP TABLE "product_config_timings"`);
    }

}
