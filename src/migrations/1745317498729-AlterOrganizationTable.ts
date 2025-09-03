import { MigrationInterface, QueryRunner } from 'typeorm';

export class AlterOrganizationTable1745317498729 implements MigrationInterface {
  name = 'AlterOrganizationTable1745317498729';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "organization" ADD "subscriber_details" jsonb NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "organization" ADD "created_at" TIMESTAMP NOT NULL DEFAULT now()`,
    );
    await queryRunner.query(
      `ALTER TABLE "organization" ADD "updated_at" TIMESTAMP NOT NULL DEFAULT now()`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "organization" DROP COLUMN "updated_at"`,
    );
    await queryRunner.query(
      `ALTER TABLE "organization" DROP COLUMN "created_at"`,
    );
    await queryRunner.query(
      `ALTER TABLE "organization" DROP COLUMN "subscriber_details"`,
    );
  }
}
