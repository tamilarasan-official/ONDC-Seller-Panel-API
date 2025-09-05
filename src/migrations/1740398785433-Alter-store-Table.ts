import { MigrationInterface, QueryRunner } from 'typeorm';

export class AlterStoreTable1740398785433 implements MigrationInterface {
  name = 'AlterStoreTable1740398785433';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "store" ADD "udhayam_id" character varying(255)`,
    );
    await queryRunner.query(`ALTER TABLE "store" DROP COLUMN "status"`);
    await queryRunner.query(
      `CREATE TYPE "public"."store_status_enum" AS ENUM('pending', 'active', 'inactive')`,
    );
    await queryRunner.query(
      `ALTER TABLE "store" ADD "status" "public"."store_status_enum" NOT NULL DEFAULT 'pending'`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "store" DROP COLUMN "status"`);
    await queryRunner.query(`DROP TYPE "public"."store_status_enum"`);
    await queryRunner.query(
      `ALTER TABLE "store" ADD "status" boolean NOT NULL DEFAULT false`,
    );
    await queryRunner.query(`ALTER TABLE "store" DROP COLUMN "udhayam_id"`);
  }
}
