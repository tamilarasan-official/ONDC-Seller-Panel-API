import { MigrationInterface, QueryRunner, TableColumn } from 'typeorm';

export class AddTipAmountAndShippingChargeToInvoice1763000000003 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // Check if columns already exist
    const table = await queryRunner.getTable('invoice');
    
    const hasShippingChargeColumn = table?.columns.some(
      (column) => column.name === 'shipping_charge',
    );
    
    const hasTipAmountColumn = table?.columns.some(
      (column) => column.name === 'tip_amount',
    );

    // Add shipping_charge column if it doesn't exist
    if (!hasShippingChargeColumn) {
      await queryRunner.addColumn(
        'invoice',
        new TableColumn({
          name: 'shipping_charge',
          type: 'decimal',
          precision: 10,
          scale: 2,
          isNullable: false,
          default: 0,
        }),
      );
    }

    // Add tip_amount column if it doesn't exist
    if (!hasTipAmountColumn) {
      await queryRunner.addColumn(
        'invoice',
        new TableColumn({
          name: 'tip_amount',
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
    // Check if columns exist before dropping
    const table = await queryRunner.getTable('invoice');
    
    const hasShippingChargeColumn = table?.columns.some(
      (column) => column.name === 'shipping_charge',
    );
    
    const hasTipAmountColumn = table?.columns.some(
      (column) => column.name === 'tip_amount',
    );

    // Drop shipping_charge column if it exists
    if (hasShippingChargeColumn) {
      await queryRunner.dropColumn('invoice', 'shipping_charge');
    }

    // Drop tip_amount column if it exists
    if (hasTipAmountColumn) {
      await queryRunner.dropColumn('invoice', 'tip_amount');
    }
  }
}

