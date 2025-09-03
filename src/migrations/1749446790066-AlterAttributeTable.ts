import { MigrationInterface, QueryRunner } from 'typeorm';

export class AlterAttributeTable1749446790066 implements MigrationInterface {
  name = 'AlterAttributeTable1749446790066';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "variant" ADD "label" character varying(255)`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_f9149634307b2edff70131a52f" ON "variant" ("label") `,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX "public"."IDX_f9149634307b2edff70131a52f"`,
    );
    await queryRunner.query(`ALTER TABLE "variant" DROP COLUMN "label"`);
  }
}
