import { MigrationInterface, QueryRunner } from 'typeorm';

export class ProductVariantTable1750413763560 implements MigrationInterface {
  name = 'ProductVariantTable1750413763560';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "product_inventory" ADD "combinationId" integer`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_inventory" ADD "customizationId" integer`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_variant" ADD "format_id" character varying`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_variant" ADD "name" character varying(255)`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_variant" ADD "discount_type" character varying(20) NOT NULL DEFAULT 'flat'`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_variant" ADD "discount_value" integer NOT NULL DEFAULT '0'`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_variant" ADD "uom" character varying(20) NOT NULL DEFAULT 'unit'`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_variant" ADD "uom_value" integer NOT NULL DEFAULT '0'`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_variant" ADD "gst_percentage" integer NOT NULL DEFAULT '0'`,
    );
    await queryRunner.query(`ALTER TABLE "product" DROP COLUMN "uom_value"`);
    await queryRunner.query(
      `ALTER TABLE "product" ADD "uom_value" integer NOT NULL DEFAULT '0'`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_6b011a858bfcd83fde87abf189" ON "product_variant" ("name") `,
    );
    await queryRunner.query(
      `ALTER TABLE "product_inventory" ADD CONSTRAINT "FK_a7808140fe68b7b671370a5aca2" FOREIGN KEY ("combinationId") REFERENCES "product_variant_combination"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_inventory" ADD CONSTRAINT "FK_66171a7c959aff298e54ad3a386" FOREIGN KEY ("customizationId") REFERENCES "product_customization"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "product_inventory" DROP CONSTRAINT "FK_66171a7c959aff298e54ad3a386"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_inventory" DROP CONSTRAINT "FK_a7808140fe68b7b671370a5aca2"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_6b011a858bfcd83fde87abf189"`,
    );
    await queryRunner.query(`ALTER TABLE "product" DROP COLUMN "uom_value"`);
    await queryRunner.query(
      `ALTER TABLE "product" ADD "uom_value" character varying(20) NOT NULL DEFAULT 'unit'`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_variant" DROP COLUMN "gst_percentage"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_variant" DROP COLUMN "uom_value"`,
    );
    await queryRunner.query(`ALTER TABLE "product_variant" DROP COLUMN "uom"`);
    await queryRunner.query(
      `ALTER TABLE "product_variant" DROP COLUMN "discount_value"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_variant" DROP COLUMN "discount_type"`,
    );
    await queryRunner.query(`ALTER TABLE "product_variant" DROP COLUMN "name"`);
    await queryRunner.query(
      `ALTER TABLE "product_variant" DROP COLUMN "format_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_inventory" DROP COLUMN "customizationId"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_inventory" DROP COLUMN "combinationId"`,
    );
  }
}
