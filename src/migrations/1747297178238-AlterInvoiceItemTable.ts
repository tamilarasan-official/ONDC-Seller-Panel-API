import { MigrationInterface, QueryRunner } from 'typeorm';

export class AlterInvoiceItemTable1747297178238 implements MigrationInterface {
  name = 'AlterInvoiceItemTable1747297178238';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "invoice_item" DROP CONSTRAINT "FK_d7c247790a9a177ec6c4ea3dae2"`,
    );
    await queryRunner.query(
      `ALTER TABLE "invoice_item" RENAME COLUMN "order_item_id" TO "orderItemId"`,
    );
    await queryRunner.query(
      `ALTER TABLE "invoice_item" ADD CONSTRAINT "FK_3e7f38ec8cde5133d685e436e5e" FOREIGN KEY ("orderItemId") REFERENCES "order_detail"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "invoice_item" DROP CONSTRAINT "FK_3e7f38ec8cde5133d685e436e5e"`,
    );
    await queryRunner.query(
      `ALTER TABLE "invoice_item" RENAME COLUMN "orderItemId" TO "order_item_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "invoice_item" ADD CONSTRAINT "FK_d7c247790a9a177ec6c4ea3dae2" FOREIGN KEY ("order_item_id") REFERENCES "order_detail"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }
}
