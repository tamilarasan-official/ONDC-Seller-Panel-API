import { MigrationInterface, QueryRunner } from "typeorm";

export class ProductVariantTable1750327935963 implements MigrationInterface {
    name = 'ProductVariantTable1750327935963'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "product_variant" DROP COLUMN "uom_value"`);
        await queryRunner.query(`ALTER TABLE "product_variant" ADD "uom_value" integer NOT NULL DEFAULT '0'`);
        await queryRunner.query(`ALTER TABLE "product" DROP COLUMN "uom_value"`);
        await queryRunner.query(`ALTER TABLE "product" ADD "uom_value" integer NOT NULL DEFAULT '0'`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "product" DROP COLUMN "uom_value"`);
        await queryRunner.query(`ALTER TABLE "product" ADD "uom_value" character varying(20) NOT NULL DEFAULT 'unit'`);
        await queryRunner.query(`ALTER TABLE "product_variant" DROP COLUMN "uom_value"`);
        await queryRunner.query(`ALTER TABLE "product_variant" ADD "uom_value" character varying(20) NOT NULL DEFAULT 'unit'`);
    }

}
