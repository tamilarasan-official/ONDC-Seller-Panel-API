import { MigrationInterface, QueryRunner } from 'typeorm';

export class AlterProductTable1754391222113 implements MigrationInterface {
  name = 'AlterProductTable1754391222113';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "product"
        ALTER COLUMN "discount_value" TYPE numeric(10,2) USING "discount_value"::numeric,
        ALTER COLUMN "discount_value" SET DEFAULT 0,
        ALTER COLUMN "discount_value" SET NOT NULL,
        ALTER COLUMN "uom_value" TYPE numeric(10,2) USING "uom_value"::numeric,
        ALTER COLUMN "uom_value" SET DEFAULT 0,
        ALTER COLUMN "uom_value" SET NOT NULL;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "product"
        ALTER COLUMN "discount_value" TYPE integer USING round("discount_value"),
        ALTER COLUMN "discount_value" SET DEFAULT 0,
        ALTER COLUMN "discount_value" SET NOT NULL,
        ALTER COLUMN "uom_value" TYPE integer USING round("uom_value"),
        ALTER COLUMN "uom_value" SET DEFAULT 0,
        ALTER COLUMN "uom_value" SET NOT NULL;
    `);
  }
}
