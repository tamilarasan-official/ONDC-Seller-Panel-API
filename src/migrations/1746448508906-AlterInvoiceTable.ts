import { MigrationInterface, QueryRunner } from 'typeorm';

export class AlterInvoiceTable1746448508906 implements MigrationInterface {
  name = 'AlterInvoiceTable1746448508906';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "invoice" ADD "cancel_reason_id" integer`,
    );
    await queryRunner.query(
      `ALTER TABLE "invoice" ADD "return_reason_id" integer`,
    );
    await queryRunner.query(
      `ALTER TYPE "public"."invoice_type_enum" RENAME TO "invoice_type_enum_old"`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."invoice_type_enum" AS ENUM('bill', 'cancel', 'return')`,
    );
    await queryRunner.query(
      `ALTER TABLE "invoice" ALTER COLUMN "type" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "invoice" ALTER COLUMN "type" TYPE "public"."invoice_type_enum" USING "type"::"text"::"public"."invoice_type_enum"`,
    );
    await queryRunner.query(
      `ALTER TABLE "invoice" ALTER COLUMN "type" SET DEFAULT 'bill'`,
    );
    await queryRunner.query(`DROP TYPE "public"."invoice_type_enum_old"`);
    await queryRunner.query(
      `ALTER TABLE "invoice" ADD CONSTRAINT "FK_155074872e88a86644a6a749547" FOREIGN KEY ("cancel_reason_id") REFERENCES "order_cancel_reason"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "invoice" ADD CONSTRAINT "FK_99179198e9a88891e0735934615" FOREIGN KEY ("return_reason_id") REFERENCES "order_return_reason"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "invoice" DROP CONSTRAINT "FK_99179198e9a88891e0735934615"`,
    );
    await queryRunner.query(
      `ALTER TABLE "invoice" DROP CONSTRAINT "FK_155074872e88a86644a6a749547"`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."invoice_type_enum_old" AS ENUM('billed', 'cancelled', 'returned')`,
    );
    await queryRunner.query(
      `ALTER TABLE "invoice" ALTER COLUMN "type" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "invoice" ALTER COLUMN "type" TYPE "public"."invoice_type_enum_old" USING "type"::"text"::"public"."invoice_type_enum_old"`,
    );
    await queryRunner.query(
      `ALTER TABLE "invoice" ALTER COLUMN "type" SET DEFAULT 'billed'`,
    );
    await queryRunner.query(`DROP TYPE "public"."invoice_type_enum"`);
    await queryRunner.query(
      `ALTER TYPE "public"."invoice_type_enum_old" RENAME TO "invoice_type_enum"`,
    );
    await queryRunner.query(
      `ALTER TABLE "invoice" DROP COLUMN "return_reason_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "invoice" DROP COLUMN "cancel_reason_id"`,
    );
  }
}
