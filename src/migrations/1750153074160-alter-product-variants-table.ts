import { MigrationInterface, QueryRunner } from "typeorm";

export class AlterProductVariantsTable1750153074160 implements MigrationInterface {
    name = 'AlterProductVariantsTable1750153074160'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "product_variant" DROP CONSTRAINT "FK_ca67dd080aac5ecf99609960cd2"`);
        await queryRunner.query(`ALTER TABLE "product_variant" DROP COLUMN "UOM_value"`);
        await queryRunner.query(`ALTER TABLE "product_variant" DROP COLUMN "UOM"`);
        await queryRunner.query(`ALTER TABLE "product_variant" ADD "uom" character varying(20) NOT NULL DEFAULT 'unit'`);
        await queryRunner.query(`ALTER TABLE "product_variant" ADD "uom_value" character varying(20) NOT NULL DEFAULT 'unit'`);
        await queryRunner.query(`ALTER TABLE "product_variant" ADD "productId" integer`);
        await queryRunner.query(`ALTER TABLE "product_variant" DROP COLUMN "product_id"`);
        await queryRunner.query(`ALTER TABLE "product_variant" ADD "product_id" character varying`);
        await queryRunner.query(`ALTER TABLE "product_variant" ADD CONSTRAINT "FK_6e420052844edf3a5506d863ce6" FOREIGN KEY ("productId") REFERENCES "product"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "product_variant" DROP CONSTRAINT "FK_6e420052844edf3a5506d863ce6"`);
        await queryRunner.query(`ALTER TABLE "product_variant" DROP COLUMN "product_id"`);
        await queryRunner.query(`ALTER TABLE "product_variant" ADD "product_id" integer`);
        await queryRunner.query(`ALTER TABLE "product_variant" DROP COLUMN "productId"`);
        await queryRunner.query(`ALTER TABLE "product_variant" DROP COLUMN "uom_value"`);
        await queryRunner.query(`ALTER TABLE "product_variant" DROP COLUMN "uom"`);
        await queryRunner.query(`ALTER TABLE "product_variant" ADD "UOM" character varying(20) NOT NULL DEFAULT 'unit'`);
        await queryRunner.query(`ALTER TABLE "product_variant" ADD "UOM_value" character varying(20) NOT NULL DEFAULT 'unit'`);
        await queryRunner.query(`ALTER TABLE "product_variant" ADD CONSTRAINT "FK_ca67dd080aac5ecf99609960cd2" FOREIGN KEY ("product_id") REFERENCES "product"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    }

}
