import { MigrationInterface, QueryRunner } from 'typeorm';

export class AlterProductTable1754052804687 implements MigrationInterface {
  name = 'AlterProductTable1754052804687';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "product" ADD "reference_code" character varying(50)`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_a4dc083c07c54a72c2bf93197b" ON "product" ("reference_code") `,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX "public"."IDX_a4dc083c07c54a72c2bf93197b"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product" DROP COLUMN "reference_code"`,
    );
  }
}
