import { MigrationInterface, QueryRunner } from 'typeorm';

export class AlterProductTableChangeIsCustomizationToIsAddonItem1751260996331
  implements MigrationInterface
{
  name = 'AlterProductTableChangeIsCustomizationToIsAddonItem1751260996331';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "product" DROP COLUMN "have_customization"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product" ADD "is_addon_item" boolean NOT NULL DEFAULT false`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_inventory" DROP CONSTRAINT "FK_66171a7c959aff298e54ad3a386"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_inventory" DROP CONSTRAINT "FK_a7808140fe68b7b671370a5aca2"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_inventory" DROP CONSTRAINT "FK_2b485307f86bb7dc32dd0d64279"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_customization_addon" DROP CONSTRAINT "FK_d998f11799db9db103a2ab4ba47"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_customization_addon" DROP CONSTRAINT "FK_cfc6b59980005e18548918bd218"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_customization" DROP CONSTRAINT "FK_422d94c2fcf609e2214d1ceac65"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_customization" DROP CONSTRAINT "FK_d888fbcf2be6b00c3b476c8e68c"`,
    );
    await queryRunner.query(
      `CREATE TABLE "product_addon" ("id" SERIAL NOT NULL, "is_default" boolean NOT NULL DEFAULT false, "customizationCategoryId" integer, "productId" integer, "addonId" integer, CONSTRAINT "PK_f4b55fe4acb51b849ebe15d63ba" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_inventory" DROP COLUMN "productInventoryId"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_inventory" DROP COLUMN "combinationId"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_inventory" DROP COLUMN "customizationId"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_customization_addon" DROP COLUMN "product_customization_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_customization_addon" DROP COLUMN "customization_category_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_customization" DROP COLUMN "price"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_customization" DROP COLUMN "stock"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_customization" DROP COLUMN "is_veg"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_customization" DROP COLUMN "default"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_customization" DROP COLUMN "productId"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_customization" DROP COLUMN "customizationCategoryId"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_customization" DROP COLUMN "original_price"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_customization" DROP COLUMN "gst_percentage"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_customization" DROP COLUMN "name"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_customization" DROP COLUMN "description"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_customization" DROP COLUMN "image"`,
    );
    await queryRunner.query(
      `ALTER TABLE "customization_category" ADD "productId" integer`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_inventory" ADD "productVariantId" integer`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_inventory" ADD "productAddonId" integer`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_variant" RENAME COLUMN "format_id" TO "fid"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_addon" ADD "fid" character varying(50)`,
    );
    await queryRunner.query(
      `ALTER TABLE "product" ADD "fid" character varying(50)`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_addon" ADD "is_deleted" boolean NOT NULL DEFAULT false`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_607f68ba822c7175d2c576d92f" ON "product_addon" ("fid") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_0639c95bc302edfca6d295d1ae" ON "product" ("fid") `,
    );
    await queryRunner.query(
      `ALTER TABLE "customization_category" ADD CONSTRAINT "FK_066396bbfbefac523b6790de0c0" FOREIGN KEY ("productId") REFERENCES "product"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_addon" ADD CONSTRAINT "FK_4c2c8b114ab946cd65352c17277" FOREIGN KEY ("customizationCategoryId") REFERENCES "customization_category"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_addon" ADD CONSTRAINT "FK_a3dbd505518d797c7b06b872612" FOREIGN KEY ("productId") REFERENCES "product"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_addon" ADD CONSTRAINT "FK_7eb2607ec0f7c48bad351e4a197" FOREIGN KEY ("addonId") REFERENCES "product"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_inventory" ADD CONSTRAINT "FK_a8b55a7109620042adb60d30721" FOREIGN KEY ("productVariantId") REFERENCES "product_variant"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_inventory" ADD CONSTRAINT "FK_2ca90decdce798ccd889fd6c9e4" FOREIGN KEY ("productAddonId") REFERENCES "product_addon"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `DROP TABLE IF EXISTS "product_customization_addon" CASCADE`,
    );
    await queryRunner.query(
      `DROP TABLE IF EXISTS "product_customization" CASCADE`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "product" DROP COLUMN "is_addon_item"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product" ADD "have_customization" boolean NOT NULL DEFAULT false`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_inventory" DROP CONSTRAINT "FK_2ca90decdce798ccd889fd6c9e4"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_inventory" DROP CONSTRAINT "FK_a8b55a7109620042adb60d30721"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_addon" DROP CONSTRAINT "FK_7eb2607ec0f7c48bad351e4a197"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_addon" DROP CONSTRAINT "FK_a3dbd505518d797c7b06b872612"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_addon" DROP CONSTRAINT "FK_4c2c8b114ab946cd65352c17277"`,
    );
    await queryRunner.query(
      `ALTER TABLE "customization_category" DROP CONSTRAINT "FK_066396bbfbefac523b6790de0c0"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_addon" DROP COLUMN "is_deleted"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_inventory" DROP COLUMN "productAddonId"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_inventory" DROP COLUMN "productVariantId"`,
    );
    await queryRunner.query(
      `ALTER TABLE "customization_category" DROP COLUMN "productId"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_customization" ADD "image" text`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_customization" ADD "description" text`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_customization" ADD "name" character varying(255) NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_customization" ADD "gst_percentage" integer NOT NULL DEFAULT '0'`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_customization" ADD "original_price" numeric(10,2) NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_customization" ADD "customizationCategoryId" integer`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_customization" ADD "productId" integer`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_customization" ADD "default" boolean NOT NULL DEFAULT false`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_customization" ADD "is_veg" boolean NOT NULL DEFAULT false`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_customization" ADD "stock" integer NOT NULL DEFAULT '1'`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_customization" ADD "price" numeric(10,2) NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_customization_addon" ADD "customization_category_id" integer`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_customization_addon" ADD "product_customization_id" integer`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_inventory" ADD "customizationId" integer`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_inventory" ADD "combinationId" integer`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_inventory" ADD "productInventoryId" integer`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_0639c95bc302edfca6d295d1ae"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_607f68ba822c7175d2c576d92f"`,
    );
    await queryRunner.query(`ALTER TABLE "product" DROP COLUMN "fid"`);
    await queryRunner.query(`ALTER TABLE "product_addon" DROP COLUMN "fid"`);
    await queryRunner.query(
      `ALTER TABLE "product_variant" RENAME COLUMN "fid" TO "format_id"`,
    );
    await queryRunner.query(`DROP TABLE "product_addon"`);
    await queryRunner.query(
      `ALTER TABLE "product_customization" ADD CONSTRAINT "FK_d888fbcf2be6b00c3b476c8e68c" FOREIGN KEY ("productId") REFERENCES "product"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_customization" ADD CONSTRAINT "FK_422d94c2fcf609e2214d1ceac65" FOREIGN KEY ("customizationCategoryId") REFERENCES "customization_category"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_customization_addon" ADD CONSTRAINT "FK_cfc6b59980005e18548918bd218" FOREIGN KEY ("product_customization_id") REFERENCES "product_customization"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_customization_addon" ADD CONSTRAINT "FK_d998f11799db9db103a2ab4ba47" FOREIGN KEY ("customization_category_id") REFERENCES "customization_category"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_inventory" ADD CONSTRAINT "FK_2b485307f86bb7dc32dd0d64279" FOREIGN KEY ("productInventoryId") REFERENCES "variant"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_inventory" ADD CONSTRAINT "FK_a7808140fe68b7b671370a5aca2" FOREIGN KEY ("combinationId") REFERENCES "product_variant_combination"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_inventory" ADD CONSTRAINT "FK_66171a7c959aff298e54ad3a386" FOREIGN KEY ("customizationId") REFERENCES "product_customization"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }
}
