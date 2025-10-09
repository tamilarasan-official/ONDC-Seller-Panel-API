import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateProductsCustomizationTable1740635389856
  implements MigrationInterface
{
  name = 'CreateProductsCustomizationTable1740635389856';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "product_image" ("id" SERIAL NOT NULL, "image" character varying(255) NOT NULL, "status" boolean, "productId" integer, CONSTRAINT "PK_99d98a80f57857d51b5f63c8240" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "product_tag" ("id" SERIAL NOT NULL, "name" character varying(255) NOT NULL, "productId" integer, CONSTRAINT "PK_1439455c6528caa94fcc8564fda" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "product_manufacturer" ("id" SERIAL NOT NULL, "name" character varying(255) NOT NULL, CONSTRAINT "PK_e694a056cfdd66f7dc01daedc2b" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "product_categorized_detail" ("id" SERIAL NOT NULL, "manufacture_date" date, "expiry_date" date, "author" character varying(255), "language" character varying(255), "country_of_origin" character varying(255), "pages" character varying(255), "binding" character varying(255), "is_isbn_synced" boolean DEFAULT false, "isbn" character varying(255), "instructions" character varying(255), "nutritional_information" character varying(255), "additive_information" character varying(255), "back_image" character varying(255), "manufacturer_fssai_no" character varying(255), "importer_fssai_no" character varying(255), "is_pre_packed" boolean DEFAULT false, "is_veg" boolean DEFAULT false, "warranty" character varying(255), "refurbished" boolean DEFAULT false, "contact" character varying(255), "prescription_required" boolean, "energy_rating" character varying(20), CONSTRAINT "PK_23b63b3e8da9f919d067043d429" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "product_inventory" ("id" SERIAL NOT NULL, "quantity" integer NOT NULL DEFAULT '0', "productId" integer, "productInventoryId" integer, CONSTRAINT "PK_84e9362e0a5bf063e561d9452ba" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "product_variant" ("id" SERIAL NOT NULL, "sku" character varying(255) NOT NULL, "barcode" character varying(255) NOT NULL, "price" numeric(10,2) NOT NULL, "sale_price" numeric(10,2) NOT NULL, "image" character varying(255), "productId" integer, "productVariantId" integer, CONSTRAINT "PK_1ab69c9935c61f7c70791ae0a9f" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "customization_category_config" ("id" SERIAL NOT NULL, "field_type" character varying(255) NOT NULL, "minimum" integer NOT NULL, "maximum" integer NOT NULL, "sequence" integer NOT NULL, CONSTRAINT "PK_58ddec6e263215fbb3ec6b214e9" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "customization_category" ("id" SERIAL NOT NULL, "name" character varying(255) NOT NULL, "description" text, "default" boolean NOT NULL DEFAULT false, "cust_cat_config_id" integer, CONSTRAINT "REL_3c2eb3257ae7f63f173252424e" UNIQUE ("cust_cat_config_id"), CONSTRAINT "PK_ed80611bdf3bd3c14af0067d88b" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "product_customization" ("id" SERIAL NOT NULL, "name" character varying(255) NOT NULL, "description" text, "price" numeric(10,2) NOT NULL, "stock" integer NOT NULL DEFAULT '1', "is_veg" boolean NOT NULL DEFAULT false, "image" character varying(255), "default" boolean NOT NULL DEFAULT false, "productId" integer, "customizationCategoryId" integer, CONSTRAINT "PK_50c2d246a8232b656d9698082c6" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "product" ("id" SERIAL NOT NULL, "name" character varying(255) NOT NULL, "short_description" text, "sku" character varying(50) NOT NULL, "barcode" character varying(50), "max_sale_quantity" integer NOT NULL DEFAULT '0', "original_price" numeric(10,2) NOT NULL, "price" numeric(10,2) NOT NULL, "discount" numeric(10,2) NOT NULL DEFAULT '0', "gst_percentage" numeric(10,2) NOT NULL DEFAULT '0', "gst_price" numeric(10,2) NOT NULL DEFAULT '0', "is_gst_inclusive" boolean NOT NULL DEFAULT false, "length" numeric(10,2) NOT NULL DEFAULT '0', "breadth" numeric(10,2) NOT NULL DEFAULT '0', "height" numeric(10,2) NOT NULL DEFAULT '0', "dimension_uom" character varying(10) NOT NULL DEFAULT 'cm', "weight" numeric(10,2) NOT NULL DEFAULT '0', "weight_uom" character varying(10) NOT NULL DEFAULT 'kg', "is_cancellable" boolean NOT NULL DEFAULT false, "is_returnable" boolean NOT NULL DEFAULT false, "return_window" integer NOT NULL DEFAULT '0', "shipment_buffer_window" integer NOT NULL DEFAULT '0', "status" boolean NOT NULL DEFAULT false, "uom" character varying(20) NOT NULL DEFAULT 'unit', "thumbnail_image" character varying(255), "long_description" text, "sequence" integer NOT NULL, "storeId" integer NOT NULL, "categoryId" integer NOT NULL, "product_manufacturer_id" integer, "product_categorized_detail_id" integer, CONSTRAINT "UQ_34f6ca1cd897cc926bdcca1ca39" UNIQUE ("sku"), CONSTRAINT "REL_928fe6f4ebfe96404991df1866" UNIQUE ("product_manufacturer_id"), CONSTRAINT "REL_67357b5105a02f92d4987c1b34" UNIQUE ("product_categorized_detail_id"), CONSTRAINT "PK_bebc9158e480b949565b4dc7a82" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_image" ADD CONSTRAINT "FK_40ca0cd115ef1ff35351bed8da2" FOREIGN KEY ("productId") REFERENCES "product"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_tag" ADD CONSTRAINT "FK_fd22d97428d2b0c25be95fb3567" FOREIGN KEY ("productId") REFERENCES "product"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_inventory" ADD CONSTRAINT "FK_3a5217b38a320b18071ab4e127c" FOREIGN KEY ("productId") REFERENCES "product"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_inventory" ADD CONSTRAINT "FK_2b485307f86bb7dc32dd0d64279" FOREIGN KEY ("productInventoryId") REFERENCES "variant"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_variant" ADD CONSTRAINT "FK_6e420052844edf3a5506d863ce6" FOREIGN KEY ("productId") REFERENCES "product"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_variant" ADD CONSTRAINT "FK_8b44ccc612a4de28ebcdffa2059" FOREIGN KEY ("productVariantId") REFERENCES "variant"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "customization_category" ADD CONSTRAINT "FK_3c2eb3257ae7f63f173252424e1" FOREIGN KEY ("cust_cat_config_id") REFERENCES "customization_category_config"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_customization" ADD CONSTRAINT "FK_d888fbcf2be6b00c3b476c8e68c" FOREIGN KEY ("productId") REFERENCES "product"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_customization" ADD CONSTRAINT "FK_422d94c2fcf609e2214d1ceac65" FOREIGN KEY ("customizationCategoryId") REFERENCES "customization_category"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "product" ADD CONSTRAINT "FK_32eaa54ad96b26459158464379a" FOREIGN KEY ("storeId") REFERENCES "store"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "product" ADD CONSTRAINT "FK_ff0c0301a95e517153df97f6812" FOREIGN KEY ("categoryId") REFERENCES "product_category"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "product" ADD CONSTRAINT "FK_928fe6f4ebfe96404991df1866f" FOREIGN KEY ("product_manufacturer_id") REFERENCES "product_manufacturer"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "product" ADD CONSTRAINT "FK_67357b5105a02f92d4987c1b346" FOREIGN KEY ("product_categorized_detail_id") REFERENCES "product_categorized_detail"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "product" DROP CONSTRAINT "FK_67357b5105a02f92d4987c1b346"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product" DROP CONSTRAINT "FK_928fe6f4ebfe96404991df1866f"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product" DROP CONSTRAINT "FK_ff0c0301a95e517153df97f6812"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product" DROP CONSTRAINT "FK_32eaa54ad96b26459158464379a"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_customization" DROP CONSTRAINT "FK_422d94c2fcf609e2214d1ceac65"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_customization" DROP CONSTRAINT "FK_d888fbcf2be6b00c3b476c8e68c"`,
    );
    await queryRunner.query(
      `ALTER TABLE "customization_category" DROP CONSTRAINT "FK_3c2eb3257ae7f63f173252424e1"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_variant" DROP CONSTRAINT "FK_8b44ccc612a4de28ebcdffa2059"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_variant" DROP CONSTRAINT "FK_6e420052844edf3a5506d863ce6"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_inventory" DROP CONSTRAINT "FK_2b485307f86bb7dc32dd0d64279"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_inventory" DROP CONSTRAINT "FK_3a5217b38a320b18071ab4e127c"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_tag" DROP CONSTRAINT "FK_fd22d97428d2b0c25be95fb3567"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_image" DROP CONSTRAINT "FK_40ca0cd115ef1ff35351bed8da2"`,
    );
    await queryRunner.query(`DROP TABLE "product"`);
    await queryRunner.query(`DROP TABLE "product_customization"`);
    await queryRunner.query(`DROP TABLE "customization_category"`);
    await queryRunner.query(`DROP TABLE "customization_category_config"`);
    await queryRunner.query(`DROP TABLE "product_variant"`);
    await queryRunner.query(`DROP TABLE "product_inventory"`);
    await queryRunner.query(`DROP TABLE "product_categorized_detail"`);
    await queryRunner.query(`DROP TABLE "product_manufacturer"`);
    await queryRunner.query(`DROP TABLE "product_tag"`);
    await queryRunner.query(`DROP TABLE "product_image"`);
  }
}
