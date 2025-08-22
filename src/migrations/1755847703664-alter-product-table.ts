import { MigrationInterface, QueryRunner } from "typeorm";

export class AlterProductTable1755847703664 implements MigrationInterface {
    name = 'AlterProductTable1755847703664'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "product_product_timings_store_config_product_timings" ("productId" integer NOT NULL, "storeConfigProductTimingsId" integer NOT NULL, CONSTRAINT "PK_00d0aaeaa8c7c690c5ec1670416" PRIMARY KEY ("productId", "storeConfigProductTimingsId"))`);
        await queryRunner.query(`CREATE INDEX "IDX_8280299127ba9ca0ad402a5cc1" ON "product_product_timings_store_config_product_timings" ("productId") `);
        await queryRunner.query(`CREATE INDEX "IDX_3ddb69dd8f7f9b763765101c96" ON "product_product_timings_store_config_product_timings" ("storeConfigProductTimingsId") `);
        await queryRunner.query(`ALTER TABLE "product_product_timings_store_config_product_timings" ADD CONSTRAINT "FK_8280299127ba9ca0ad402a5cc1a" FOREIGN KEY ("productId") REFERENCES "product"("id") ON DELETE CASCADE ON UPDATE CASCADE`);
        await queryRunner.query(`ALTER TABLE "product_product_timings_store_config_product_timings" ADD CONSTRAINT "FK_3ddb69dd8f7f9b763765101c965" FOREIGN KEY ("storeConfigProductTimingsId") REFERENCES "store_config_product_timings"("id") ON DELETE CASCADE ON UPDATE CASCADE`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "product_product_timings_store_config_product_timings" DROP CONSTRAINT "FK_3ddb69dd8f7f9b763765101c965"`);
        await queryRunner.query(`ALTER TABLE "product_product_timings_store_config_product_timings" DROP CONSTRAINT "FK_8280299127ba9ca0ad402a5cc1a"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_3ddb69dd8f7f9b763765101c96"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_8280299127ba9ca0ad402a5cc1"`);
        await queryRunner.query(`DROP TABLE "product_product_timings_store_config_product_timings"`);
    }

}
