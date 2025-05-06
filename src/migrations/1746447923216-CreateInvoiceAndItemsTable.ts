import { MigrationInterface, QueryRunner } from "typeorm";

export class CreateInvoiceAndItemsTable1746447923216 implements MigrationInterface {
    name = 'CreateInvoiceAndItemsTable1746447923216'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "order" DROP CONSTRAINT "FK_96536ac6ca78d4c4203fa3f426d"`);
        await queryRunner.query(`CREATE TYPE "public"."invoice_type_enum" AS ENUM('billed', 'cancelled', 'returned')`);
        await queryRunner.query(`CREATE TABLE "invoice" ("id" SERIAL NOT NULL, "code" uuid NOT NULL DEFAULT uuid_generate_v4(), "type" "public"."invoice_type_enum" NOT NULL DEFAULT 'billed', "status" character varying(255) NOT NULL, "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "order_id" integer NOT NULL, CONSTRAINT "PK_15d25c200d9bcd8a33f698daf18" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "invoice_item" ("id" SERIAL NOT NULL, "quantity" integer NOT NULL, "invoice_id" integer NOT NULL, "order_item_id" integer NOT NULL, CONSTRAINT "PK_621317346abdf61295516f3cb76" PRIMARY KEY ("id"))`);
        await queryRunner.query(`ALTER TABLE "order" DROP COLUMN "cancel_reason_id"`);
        await queryRunner.query(`ALTER TABLE "invoice" ADD CONSTRAINT "FK_1e74a9888e5e228184769ba3dfd" FOREIGN KEY ("order_id") REFERENCES "order"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "invoice_item" ADD CONSTRAINT "FK_9830c1881dd701d440c2164c3cd" FOREIGN KEY ("invoice_id") REFERENCES "invoice"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "invoice_item" ADD CONSTRAINT "FK_d7c247790a9a177ec6c4ea3dae2" FOREIGN KEY ("order_item_id") REFERENCES "order_detail"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "invoice_item" DROP CONSTRAINT "FK_d7c247790a9a177ec6c4ea3dae2"`);
        await queryRunner.query(`ALTER TABLE "invoice_item" DROP CONSTRAINT "FK_9830c1881dd701d440c2164c3cd"`);
        await queryRunner.query(`ALTER TABLE "invoice" DROP CONSTRAINT "FK_1e74a9888e5e228184769ba3dfd"`);
        await queryRunner.query(`ALTER TABLE "order" ADD "cancel_reason_id" integer`);
        await queryRunner.query(`DROP TABLE "invoice_item"`);
        await queryRunner.query(`DROP TABLE "invoice"`);
        await queryRunner.query(`DROP TYPE "public"."invoice_type_enum"`);
        await queryRunner.query(`ALTER TABLE "order" ADD CONSTRAINT "FK_96536ac6ca78d4c4203fa3f426d" FOREIGN KEY ("cancel_reason_id") REFERENCES "order_cancel_reason"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
    }

}
