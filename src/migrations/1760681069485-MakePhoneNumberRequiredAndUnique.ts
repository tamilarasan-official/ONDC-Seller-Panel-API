import { MigrationInterface, QueryRunner } from 'typeorm';

export class MakePhoneNumberRequiredAndUnique1760681069485 implements MigrationInterface {
  name = 'MakePhoneNumberRequiredAndUnique1760681069485';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // STEP 1: Handle null phone numbers first
    await queryRunner.query(
      `UPDATE "user" SET "phone_number" = '0000000000' WHERE "phone_number" IS NULL`
    );

    // STEP 2: Make the column NOT NULL and add unique constraint in one operation
    // Note: This will fail if there are duplicate phone numbers in the database
    // Make sure to resolve duplicates manually before running this migration
    await queryRunner.query(
      `ALTER TABLE "user" ALTER COLUMN "phone_number" SET NOT NULL, ADD CONSTRAINT "UQ_user_phone_number" UNIQUE ("phone_number")`
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Remove the unique constraint
    await queryRunner.query(
      `ALTER TABLE "user" DROP CONSTRAINT "UQ_user_phone_number"`
    );

    // Allow null values again
    await queryRunner.query(
      `ALTER TABLE "user" ALTER COLUMN "phone_number" DROP NOT NULL`
    );

    // Revert the placeholder values back to NULL
    await queryRunner.query(
      `UPDATE "user" SET "phone_number" = NULL WHERE "phone_number" = '0000000000'`
    );
  }
}
