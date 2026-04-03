import { MigrationInterface, QueryRunner, Table } from 'typeorm';

export class CreateCatalogTaxPolicyTable1776800000000 implements MigrationInterface {
  name = 'CreateCatalogTaxPolicyTable1776800000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const exists: Array<{ exists: boolean }> = await queryRunner.query(
      `SELECT EXISTS (
        SELECT 1 FROM information_schema.tables
        WHERE table_schema = current_schema() AND table_name = 'catalog_tax_policy'
      ) AS "exists"`,
    );
    if (exists[0]?.exists) {
      return;
    }

    await queryRunner.createTable(
      new Table({
        name: 'catalog_tax_policy',
        columns: [
          { name: 'id', type: 'SERIAL', isPrimary: true },
          {
            name: 'min_product_tax',
            type: 'numeric',
            precision: 5,
            scale: 2,
            default: 0,
            isNullable: false,
          },
          {
            name: 'min_seller_commission',
            type: 'numeric',
            precision: 5,
            scale: 2,
            default: 0,
            isNullable: false,
          },
          {
            name: 'fixed_product_tax',
            type: 'boolean',
            default: false,
            isNullable: false,
          },
          {
            name: 'fixed_seller_commission',
            type: 'boolean',
            default: false,
            isNullable: false,
          },
          { name: 'created_at', type: 'timestamp', default: 'now()' },
          { name: 'updated_at', type: 'timestamp', default: 'now()' },
        ],
      }),
    );

    await queryRunner.query(`
      INSERT INTO catalog_tax_policy (
        min_product_tax, min_seller_commission, fixed_product_tax, fixed_seller_commission
      )
      SELECT 0::numeric, 0::numeric, false, false
      WHERE NOT EXISTS (SELECT 1 FROM catalog_tax_policy)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS catalog_tax_policy`);
  }
}
