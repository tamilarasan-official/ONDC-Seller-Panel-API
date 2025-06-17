import { MigrationInterface, QueryRunner } from "typeorm";

export class AlterProductVariantsTable1750145994577 implements MigrationInterface {
    name = 'AlterProductVariantsTable1750145994577'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "product_variant" DROP CONSTRAINT "FK_6e420052844edf3a5506d863ce6"`);
        await queryRunner.query(`ALTER TABLE "product_variant" DROP COLUMN "productId"`);
        await queryRunner.query(`ALTER TABLE "product_variant" ADD "name" character varying(255)`);
        await queryRunner.query(`ALTER TABLE "product_variant" ADD "discount_type" character varying(20) NOT NULL DEFAULT 'flat'`);
        await queryRunner.query(`ALTER TABLE "product_variant" ADD "discount_value" integer NOT NULL DEFAULT '0'`);
        await queryRunner.query(`ALTER TABLE "product_variant" ADD "UOM" character varying(20) NOT NULL DEFAULT 'unit'`);
        await queryRunner.query(`ALTER TABLE "product_variant" ADD "UOM_value" character varying(20) NOT NULL DEFAULT 'unit'`);
        await queryRunner.query(`ALTER TABLE "product_variant" ADD "product_id" integer`);
        await queryRunner.query(`CREATE INDEX "IDX_6b011a858bfcd83fde87abf189" ON "product_variant" ("name") `);
        await queryRunner.query(`ALTER TABLE "product_variant" ADD CONSTRAINT "FK_ca67dd080aac5ecf99609960cd2" FOREIGN KEY ("product_id") REFERENCES "product"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "product_variant" DROP CONSTRAINT "FK_ca67dd080aac5ecf99609960cd2"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_6b011a858bfcd83fde87abf189"`);
        await queryRunner.query(`ALTER TABLE "product_variant" DROP COLUMN "product_id"`);
        await queryRunner.query(`ALTER TABLE "product_variant" DROP COLUMN "UOM_value"`);
        await queryRunner.query(`ALTER TABLE "product_variant" DROP COLUMN "UOM"`);
        await queryRunner.query(`ALTER TABLE "product_variant" DROP COLUMN "discount_value"`);
        await queryRunner.query(`ALTER TABLE "product_variant" DROP COLUMN "discount_type"`);
        await queryRunner.query(`ALTER TABLE "product_variant" DROP COLUMN "name"`);
        await queryRunner.query(`ALTER TABLE "product_variant" ADD "productId" integer`);
        await queryRunner.query(`ALTER TABLE "product_variant" ADD CONSTRAINT "FK_6e420052844edf3a5506d863ce6" FOREIGN KEY ("productId") REFERENCES "product"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    }

}
