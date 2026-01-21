import { MigrationInterface, QueryRunner, TableColumn } from 'typeorm';

export class AddDeliveryFeeTaxToInvoice1768894364733 implements MigrationInterface {
  name = 'AddDeliveryFeeTaxToInvoice1768894364733';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Check if column already exists
    const table = await queryRunner.getTable('invoice');
    const hasDeliveryFeeTaxColumn = table?.columns.some(
      (column) => column.name === 'delivery_fee_tax',
    );

    // Add delivery_fee_tax column if it doesn't exist
    if (!hasDeliveryFeeTaxColumn) {
      await queryRunner.addColumn(
        'invoice',
        new TableColumn({
          name: 'delivery_fee_tax',
          type: 'decimal',
          precision: 10,
          scale: 2,
          isNullable: false,
          default: 0,
        }),
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Check if column exists before dropping
    const table = await queryRunner.getTable('invoice');
    const hasDeliveryFeeTaxColumn = table?.columns.some(
      (column) => column.name === 'delivery_fee_tax',
    );

    // Drop delivery_fee_tax column if it exists
    if (hasDeliveryFeeTaxColumn) {
      await queryRunner.dropColumn('invoice', 'delivery_fee_tax');
    }
  }
}

