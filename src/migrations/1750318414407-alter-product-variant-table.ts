import { MigrationInterface, QueryRunner } from "typeorm";

export class AlterProductVariantTable1750318414407 implements MigrationInterface {
    name = 'AlterProductVariantTable1750318414407'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "product_variant" RENAME COLUMN "product_id" TO "format_id"`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "product_variant" RENAME COLUMN "format_id" TO "product_id"`);
    }

}
