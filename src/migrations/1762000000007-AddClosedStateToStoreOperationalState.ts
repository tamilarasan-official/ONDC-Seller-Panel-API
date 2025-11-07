import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddClosedStateToStoreOperationalState1762000000007 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // Drop the existing constraint
    await queryRunner.query(
      `ALTER TABLE "store_operational_state" DROP CONSTRAINT IF EXISTS "CHK_store_operational_state_effective_status"`,
    );

    // Add the updated constraint with CLOSED state
    await queryRunner.query(
      `ALTER TABLE "store_operational_state" ADD CONSTRAINT "CHK_store_operational_state_effective_status" CHECK (effective_status IN ('OPEN', 'TEMP_CLOSED', 'CLOSED_BY_SCHEDULE', 'CLOSED'))`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Revert to original constraint
    await queryRunner.query(
      `ALTER TABLE "store_operational_state" DROP CONSTRAINT IF EXISTS "CHK_store_operational_state_effective_status"`,
    );

    await queryRunner.query(
      `ALTER TABLE "store_operational_state" ADD CONSTRAINT "CHK_store_operational_state_effective_status" CHECK (effective_status IN ('OPEN', 'TEMP_CLOSED', 'CLOSED_BY_SCHEDULE'))`,
    );
  }
}

