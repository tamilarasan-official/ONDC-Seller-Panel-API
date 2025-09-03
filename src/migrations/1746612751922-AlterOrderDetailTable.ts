import { MigrationInterface, QueryRunner } from 'typeorm';

export class AlterOrderDetailTable1746612751922 implements MigrationInterface {
  name = 'AlterOrderDetailTable1746612751922';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "order_detail" ADD "total_price" numeric(10,2) NOT NULL DEFAULT '0'`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_detail" ADD "billed_quantity" integer NOT NULL DEFAULT '0'`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_detail" ADD "cancelled_quantity" integer NOT NULL DEFAULT '0'`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_detail" ADD "returned_quantity" integer NOT NULL DEFAULT '0'`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "order_detail" DROP COLUMN "returned_quantity"`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_detail" DROP COLUMN "cancelled_quantity"`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_detail" DROP COLUMN "billed_quantity"`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_detail" DROP COLUMN "total_price"`,
    );
  }
}
