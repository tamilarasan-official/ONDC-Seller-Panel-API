import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateOrderTables1744888126767 implements MigrationInterface {
  name = 'CreateOrderTables1744888126767';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "order_detail" ("id" SERIAL NOT NULL, "product_name" character varying(255) NOT NULL, "quantity" integer NOT NULL, "original_price" numeric(10,2) NOT NULL, "price" numeric(10,2) NOT NULL, "discount" numeric(10,2) NOT NULL, "gst_price" numeric(10,2) NOT NULL, "gst_percentage" numeric(10,2) NOT NULL, "is_gst_inclusive" boolean NOT NULL DEFAULT false, "orderId" integer NOT NULL, "productId" integer NOT NULL, CONSTRAINT "PK_0afbab1fa98e2fb0be8e74f6b38" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "customer_billing_address" ("id" SERIAL NOT NULL, "address1" text NOT NULL, "address2" text, "address3" text, "city" character varying(255) NOT NULL, "state" character varying(255) NOT NULL, "pincode" integer NOT NULL, "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_8abe81b9aac151ae60bf507ad15" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "customer" ("id" SERIAL NOT NULL, "name" character varying(255) NOT NULL, "email" character varying(255) NOT NULL, "phone" character varying(15) NOT NULL, "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "billing_address_id" integer, CONSTRAINT "REL_8abe81b9aac151ae60bf507ad1" UNIQUE ("billing_address_id"), CONSTRAINT "PK_a7a13f4cacb744524e44dfdad32" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "customer_shipping_address" ("id" SERIAL NOT NULL, "address1" text NOT NULL, "address2" text, "address3" text, "city" character varying(255) NOT NULL, "state" character varying(255) NOT NULL, "pincode" integer NOT NULL, "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "customerId" integer NOT NULL, CONSTRAINT "PK_1f16118b2c6595421145dcc6c36" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "order" ("id" SERIAL NOT NULL, "order_code" uuid NOT NULL DEFAULT uuid_generate_v4(), "store_data" jsonb NOT NULL, "order_through" character varying(255) NOT NULL, "delivery_type" character varying(255) NOT NULL, "payment_method" character varying(255) NOT NULL, "payment_status" character varying(255) NOT NULL, "status" character varying(255) NOT NULL, "external_order_id" character varying(255) NOT NULL, "tax_amount" numeric(10,2) NOT NULL, "discount_amount" numeric(10,2) NOT NULL, "sub_total" numeric(10,2) NOT NULL, "shipping_charge" numeric(10,2) NOT NULL, "cgst" numeric(10,2) NOT NULL, "sgst" numeric(10,2) NOT NULL, "igst" numeric(10,2) NOT NULL, "total_amount" numeric(10,2) NOT NULL, "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "storeId" integer NOT NULL, "customerId" integer NOT NULL, "shipping_address_id" integer, CONSTRAINT "REL_19b0c6293443d1b464f604c331" UNIQUE ("shipping_address_id"), CONSTRAINT "PK_1031171c13130102495201e3e20" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_detail" ADD CONSTRAINT "FK_88850b85b38a8a2ded17a1f5369" FOREIGN KEY ("orderId") REFERENCES "order"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_detail" ADD CONSTRAINT "FK_a3647bd11aed3cf968c9ce9b835" FOREIGN KEY ("productId") REFERENCES "product"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "customer" ADD CONSTRAINT "FK_8abe81b9aac151ae60bf507ad15" FOREIGN KEY ("billing_address_id") REFERENCES "customer_billing_address"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "customer_shipping_address" ADD CONSTRAINT "FK_370fc3d276b096d37423113bf09" FOREIGN KEY ("customerId") REFERENCES "customer"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "order" ADD CONSTRAINT "FK_1a79b2f719ecd9f307d62b81093" FOREIGN KEY ("storeId") REFERENCES "store"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "order" ADD CONSTRAINT "FK_124456e637cca7a415897dce659" FOREIGN KEY ("customerId") REFERENCES "customer"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "order" ADD CONSTRAINT "FK_19b0c6293443d1b464f604c3316" FOREIGN KEY ("shipping_address_id") REFERENCES "customer_shipping_address"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "order" DROP CONSTRAINT "FK_19b0c6293443d1b464f604c3316"`,
    );
    await queryRunner.query(
      `ALTER TABLE "order" DROP CONSTRAINT "FK_124456e637cca7a415897dce659"`,
    );
    await queryRunner.query(
      `ALTER TABLE "order" DROP CONSTRAINT "FK_1a79b2f719ecd9f307d62b81093"`,
    );
    await queryRunner.query(
      `ALTER TABLE "customer_shipping_address" DROP CONSTRAINT "FK_370fc3d276b096d37423113bf09"`,
    );
    await queryRunner.query(
      `ALTER TABLE "customer" DROP CONSTRAINT "FK_8abe81b9aac151ae60bf507ad15"`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_detail" DROP CONSTRAINT "FK_a3647bd11aed3cf968c9ce9b835"`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_detail" DROP CONSTRAINT "FK_88850b85b38a8a2ded17a1f5369"`,
    );
    await queryRunner.query(`DROP TABLE "order"`);
    await queryRunner.query(`DROP TABLE "customer_shipping_address"`);
    await queryRunner.query(`DROP TABLE "customer"`);
    await queryRunner.query(`DROP TABLE "customer_billing_address"`);
    await queryRunner.query(`DROP TABLE "order_detail"`);
  }
}
