import { MigrationInterface, QueryRunner, TableColumn } from 'typeorm';

export class AddTipAmountToOrder1763000000002 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // Check if tip_amount column already exists
    const table = await queryRunner.getTable('order');
    const hasTipAmountColumn = table?.columns.some(
      (column) => column.name === 'tip_amount',
    );

    if (!hasTipAmountColumn) {
      await queryRunner.addColumn(
        'order',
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
    // Check if tip_amount column exists before dropping
    const table = await queryRunner.getTable('order');
    const hasTipAmountColumn = table?.columns.some(
      (column) => column.name === 'tip_amount',
    );

    if (hasTipAmountColumn) {
      await queryRunner.dropColumn('order', 'tip_amount');
    }
  }
}

