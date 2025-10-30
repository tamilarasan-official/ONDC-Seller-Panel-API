import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddGpsToCustomerAddresses1762000000001 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "customer_billing_address" ADD COLUMN IF NOT EXISTS "gps" varchar(255)`,
    );
    await queryRunner.query(
      `ALTER TABLE "customer_shipping_address" ADD COLUMN IF NOT EXISTS "gps" varchar(255)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "customer_billing_address" DROP COLUMN IF EXISTS "gps"`,
    );
    await queryRunner.query(
      `ALTER TABLE "customer_shipping_address" DROP COLUMN IF EXISTS "gps"`,
    );
  }
}


