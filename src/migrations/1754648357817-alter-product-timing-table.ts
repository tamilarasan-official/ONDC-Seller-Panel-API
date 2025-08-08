import { MigrationInterface, QueryRunner } from "typeorm";

export class AlterProductTimingTable1754648357817 implements MigrationInterface {
    name = 'AlterProductTimingTable1754648357817'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "store_config_product_timings" ("id" SERIAL NOT NULL, "name" character varying NOT NULL, "status" boolean NOT NULL DEFAULT false, "start_time" TIME, "end_time" TIME, "configId" integer, CONSTRAINT "PK_193c13e31f72b5df167a2c20507" PRIMARY KEY ("id"))`);
        await queryRunner.query(`ALTER TABLE "store_config_product_timings" ADD CONSTRAINT "FK_1bfeff70990ce8548aad3e7efd6" FOREIGN KEY ("configId") REFERENCES "store_config"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "store_config_product_timings" DROP CONSTRAINT "FK_1bfeff70990ce8548aad3e7efd6"`);
        await queryRunner.query(`DROP TABLE "store_config_product_timings"`);
    }

}
