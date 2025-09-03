import { MigrationInterface, QueryRunner } from 'typeorm';

export class AlterProductTables1748425297863 implements MigrationInterface {
  name = 'AlterProductTables1748425297863';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "product_variant" DROP CONSTRAINT "FK_8b44ccc612a4de28ebcdffa2059"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product" DROP CONSTRAINT "FK_67357b5105a02f92d4987c1b346"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_variant" RENAME COLUMN "productVariantId" TO "stock_quantity"`,
    );
    await queryRunner.query(
      `CREATE TABLE "product_variant_combination" ("id" SERIAL NOT NULL, "productVariantId" integer, "variantId" integer, "attributeId" integer, CONSTRAINT "PK_5cadec0fd04091f47bdbb8dd1cb" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(`ALTER TABLE "product" DROP COLUMN "discount"`);
    await queryRunner.query(
      `ALTER TABLE "product" DROP COLUMN "is_gst_inclusive"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product" DROP CONSTRAINT "REL_67357b5105a02f92d4987c1b34"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product" DROP COLUMN "product_categorized_detail_id"`,
    );
    await queryRunner.query(`ALTER TABLE "product" DROP COLUMN "meta_title"`);
    await queryRunner.query(
      `ALTER TABLE "product" DROP COLUMN "meta_description"`,
    );
    await queryRunner.query(`ALTER TABLE "product" DROP COLUMN "meta_image"`);
    await queryRunner.query(`ALTER TABLE "order_item" DROP COLUMN "discount"`);
    await queryRunner.query(
      `ALTER TABLE "product" ADD "discount_type" character varying(20) NOT NULL DEFAULT 'flat'`,
    );
    await queryRunner.query(
      `ALTER TABLE "product" ADD "discount_value" numeric(10,2) NOT NULL DEFAULT '0'`,
    );
    await queryRunner.query(
      `ALTER TABLE "product" ADD "uom_value" character varying(20) NOT NULL DEFAULT 'unit'`,
    );
    await queryRunner.query(
      `ALTER TABLE "product" ADD "have_variant" boolean NOT NULL DEFAULT false`,
    );
    await queryRunner.query(
      `ALTER TABLE "product" ADD "have_customization" boolean NOT NULL DEFAULT false`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_item" ADD "discount_type" character varying(20) NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_item" ADD "discount_value" numeric(10,2) NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_image" ALTER COLUMN "image" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_variant" ALTER COLUMN "stock_quantity" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_variant" ALTER COLUMN "stock_quantity" SET DEFAULT '0'`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_variant_combination" ADD CONSTRAINT "FK_b28cb0e4160b51a4f65ee433a01" FOREIGN KEY ("productVariantId") REFERENCES "product_variant"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_variant_combination" ADD CONSTRAINT "FK_d76af34175e9fa100264c8b1a3b" FOREIGN KEY ("variantId") REFERENCES "variant"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_variant_combination" ADD CONSTRAINT "FK_e95432ead38238b73bc7c8f403c" FOREIGN KEY ("attributeId") REFERENCES "attribute"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "product_variant_combination" DROP CONSTRAINT "FK_e95432ead38238b73bc7c8f403c"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_variant_combination" DROP CONSTRAINT "FK_d76af34175e9fa100264c8b1a3b"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_variant_combination" DROP CONSTRAINT "FK_b28cb0e4160b51a4f65ee433a01"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_variant" ALTER COLUMN "stock_quantity" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_variant" ALTER COLUMN "stock_quantity" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_image" ALTER COLUMN "image" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_item" DROP COLUMN "discount_value"`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_item" DROP COLUMN "discount_type"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product" DROP COLUMN "have_customization"`,
    );
    await queryRunner.query(`ALTER TABLE "product" DROP COLUMN "have_variant"`);
    await queryRunner.query(`ALTER TABLE "product" DROP COLUMN "uom_value"`);
    await queryRunner.query(
      `ALTER TABLE "product" DROP COLUMN "discount_value"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product" DROP COLUMN "discount_type"`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_item" ADD "discount" numeric(10,2) NOT NULL`,
    );
    await queryRunner.query(`ALTER TABLE "product" ADD "meta_image" text`);
    await queryRunner.query(
      `ALTER TABLE "product" ADD "meta_description" text`,
    );
    await queryRunner.query(
      `ALTER TABLE "product" ADD "meta_title" character varying(255)`,
    );
    await queryRunner.query(
      `ALTER TABLE "product" ADD "product_categorized_detail_id" integer`,
    );
    await queryRunner.query(
      `ALTER TABLE "product" ADD CONSTRAINT "REL_67357b5105a02f92d4987c1b34" UNIQUE ("product_categorized_detail_id")`,
    );
    await queryRunner.query(
      `ALTER TABLE "product" ADD "is_gst_inclusive" boolean NOT NULL DEFAULT false`,
    );
    await queryRunner.query(
      `ALTER TABLE "product" ADD "discount" numeric(10,2) NOT NULL DEFAULT '0'`,
    );
    await queryRunner.query(`DROP TABLE "product_variant_combination"`);
    await queryRunner.query(
      `ALTER TABLE "product_variant" RENAME COLUMN "stock_quantity" TO "productVariantId"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product" ADD CONSTRAINT "FK_67357b5105a02f92d4987c1b346" FOREIGN KEY ("product_categorized_detail_id") REFERENCES "product_categorized_detail"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_variant" ADD CONSTRAINT "FK_8b44ccc612a4de28ebcdffa2059" FOREIGN KEY ("productVariantId") REFERENCES "variant"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }
}
