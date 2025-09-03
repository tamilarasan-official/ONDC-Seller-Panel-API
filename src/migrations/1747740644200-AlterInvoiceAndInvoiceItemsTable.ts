import { MigrationInterface, QueryRunner } from 'typeorm';

export class AlterInvoiceAndInvoiceItemsTable1747740644200
  implements MigrationInterface
{
  name = 'AlterInvoiceAndInvoiceItemsTable1747740644200';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "invoice" DROP CONSTRAINT "FK_99179198e9a88891e0735934615"`,
    );
    await queryRunner.query(
      `ALTER TABLE "invoice" DROP COLUMN "return_reason_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "invoice_item" ADD "ttl_approval" character varying(191)`,
    );
    await queryRunner.query(
      `ALTER TABLE "invoice_item" ADD "ttl_reverseqc" character varying(191)`,
    );
    await queryRunner.query(
      `ALTER TABLE "invoice_item" ADD "return_image" text`,
    );
    await queryRunner.query(
      `ALTER TABLE "invoice_item" ADD "return_reason_id" integer`,
    );
    await queryRunner.query(
      `ALTER TABLE "invoice" ADD "external_reference_value" character varying(191)`,
    );
    await queryRunner.query(
      `ALTER TABLE "invoice" ADD "is_from_buyer" boolean`,
    );
    await queryRunner.query(
      `ALTER TABLE "invoice_item" ADD CONSTRAINT "FK_fa7bd158a01b63ede53841bea5a" FOREIGN KEY ("return_reason_id") REFERENCES "order_return_reason"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "invoice_item" DROP CONSTRAINT "FK_fa7bd158a01b63ede53841bea5a"`,
    );
    await queryRunner.query(
      `ALTER TABLE "invoice" DROP COLUMN "is_from_buyer"`,
    );
    await queryRunner.query(
      `ALTER TABLE "invoice" DROP COLUMN "external_reference_value"`,
    );
    await queryRunner.query(
      `ALTER TABLE "invoice_item" DROP COLUMN "return_reason_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "invoice_item" DROP COLUMN "return_image"`,
    );
    await queryRunner.query(
      `ALTER TABLE "invoice_item" DROP COLUMN "ttl_reverseqc"`,
    );
    await queryRunner.query(
      `ALTER TABLE "invoice_item" DROP COLUMN "ttl_approval"`,
    );
    await queryRunner.query(
      `ALTER TABLE "invoice" ADD "return_reason_id" integer`,
    );
    await queryRunner.query(
      `ALTER TABLE "invoice" ADD CONSTRAINT "FK_99179198e9a88891e0735934615" FOREIGN KEY ("return_reason_id") REFERENCES "order_return_reason"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
  }
}
