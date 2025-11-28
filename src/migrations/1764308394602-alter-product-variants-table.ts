import { MigrationInterface, QueryRunner } from "typeorm";

export class AlterProductVariantsTable1764308394602 implements MigrationInterface {
    name = 'AlterProductVariantsTable1764308394602'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "product_variant" DROP CONSTRAINT "FK_product_variant_product_id"`);
        await queryRunner.query(`ALTER TABLE "product_variant" RENAME COLUMN "product_id" TO "productId"`);
        await queryRunner.query(`ALTER TABLE "product_variant" ADD CONSTRAINT "FK_6e420052844edf3a5506d863ce6" FOREIGN KEY ("productId") REFERENCES "product"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "product_variant" DROP CONSTRAINT "FK_6e420052844edf3a5506d863ce6"`);
        await queryRunner.query(`ALTER TABLE "product_variant" RENAME COLUMN "productId" TO "product_id"`);
        await queryRunner.query(`ALTER TABLE "product_variant" ADD CONSTRAINT "FK_product_variant_product_id" FOREIGN KEY ("product_id") REFERENCES "product"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    }

}
