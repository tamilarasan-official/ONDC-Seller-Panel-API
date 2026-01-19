import { MigrationInterface, QueryRunner, TableColumn } from 'typeorm';

export class AddTotalGrossAmountToOrder1769000000000 implements MigrationInterface {
    name = 'AddTotalGrossAmountToOrder1769000000000';

    public async up(queryRunner: QueryRunner): Promise<void> {
        // Check if total_gross_amount column already exists
        const table = await queryRunner.getTable('order');
        const hasTotalGrossAmountColumn = table?.columns.some(
            (column) => column.name === 'total_gross_amount',
        );

        if (!hasTotalGrossAmountColumn) {
            await queryRunner.addColumn(
                'order',
                new TableColumn({
                    name: 'total_gross_amount',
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
        // Check if total_gross_amount column exists before dropping
        const table = await queryRunner.getTable('order');
        const hasTotalGrossAmountColumn = table?.columns.some(
            (column) => column.name === 'total_gross_amount',
        );

        if (hasTotalGrossAmountColumn) {
            await queryRunner.dropColumn('order', 'total_gross_amount');
        }
    }
}

