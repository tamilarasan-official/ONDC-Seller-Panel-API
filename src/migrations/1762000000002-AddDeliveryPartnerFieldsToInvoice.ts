import { MigrationInterface, QueryRunner, TableColumn } from 'typeorm';

export class AddDeliveryPartnerFieldsToInvoice1762000000002 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "invoice" ADD COLUMN IF NOT EXISTS "delivery_reference_id" varchar(255)`,
    );
    await queryRunner.query(
      `ALTER TABLE "invoice" ADD COLUMN IF NOT EXISTS "pickup_code" varchar(50)`,
    );
    await queryRunner.query(
      `ALTER TABLE "invoice" ADD COLUMN IF NOT EXISTS "delivery_code" varchar(50)`,
    );
    await queryRunner.query(
      `ALTER TABLE "invoice" ADD COLUMN IF NOT EXISTS "agent_details" jsonb`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "invoice" DROP COLUMN IF EXISTS "delivery_reference_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "invoice" DROP COLUMN IF EXISTS "pickup_code"`,
    );
    await queryRunner.query(
      `ALTER TABLE "invoice" DROP COLUMN IF EXISTS "delivery_code"`,
    );
    await queryRunner.query(
      `ALTER TABLE "invoice" DROP COLUMN IF EXISTS "agent_details"`,
    );
  }
}

