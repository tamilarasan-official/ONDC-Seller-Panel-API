import { MigrationInterface, QueryRunner } from 'typeorm';

export class AlterInvoiceItemTable1747297907871 implements MigrationInterface {
  name = 'AlterInvoiceItemTable1747297907871';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "invoice_item" DROP CONSTRAINT "FK_3e7f38ec8cde5133d685e436e5e"`,
    );
    await queryRunner.query(
      `CREATE TABLE "order_item" ("id" SERIAL NOT NULL, "product_name" character varying(255) NOT NULL, "quantity" integer NOT NULL, "original_price" numeric(10,2) NOT NULL, "price" numeric(10,2) NOT NULL, "discount" numeric(10,2) NOT NULL, "gst_price" numeric(10,2) NOT NULL, "gst_percentage" numeric(10,2) NOT NULL, "is_gst_inclusive" boolean NOT NULL DEFAULT false, "total_price" numeric(10,2) NOT NULL DEFAULT '0', "billed_quantity" integer NOT NULL DEFAULT '0', "cancelled_quantity" integer NOT NULL DEFAULT '0', "returned_quantity" integer NOT NULL DEFAULT '0', "order_id" integer NOT NULL, "product_id" integer NOT NULL, CONSTRAINT "PK_d01158fe15b1ead5c26fd7f4e90" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_item" ADD CONSTRAINT "FK_e9674a6053adbaa1057848cddfa" FOREIGN KEY ("order_id") REFERENCES "order"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_item" ADD CONSTRAINT "FK_5e17c017aa3f5164cb2da5b1c6b" FOREIGN KEY ("product_id") REFERENCES "product"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "invoice_item" ADD CONSTRAINT "FK_3e7f38ec8cde5133d685e436e5e" FOREIGN KEY ("orderItemId") REFERENCES "order_item"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "invoice_item" DROP CONSTRAINT "FK_3e7f38ec8cde5133d685e436e5e"`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_item" DROP CONSTRAINT "FK_5e17c017aa3f5164cb2da5b1c6b"`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_item" DROP CONSTRAINT "FK_e9674a6053adbaa1057848cddfa"`,
    );
    await queryRunner.query(`DROP TABLE "order_item"`);
    await queryRunner.query(
      `ALTER TABLE "invoice_item" ADD CONSTRAINT "FK_3e7f38ec8cde5133d685e436e5e" FOREIGN KEY ("orderItemId") REFERENCES "order_detail"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
  }
}
