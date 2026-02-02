import { MigrationInterface, QueryRunner, TableColumn, TableForeignKey } from 'typeorm';

export class AddUpdatedByToAuditLog1769963588443 implements MigrationInterface {
  name = 'AddUpdatedByToAuditLog1769963588443';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable('audit_log');
    const hasUpdatedByColumn = table?.columns.some(
      (column) => column.name === 'updated_by',
    );

    if (!hasUpdatedByColumn) {
      // Add the updated_by column
      await queryRunner.addColumn(
        'audit_log',
        new TableColumn({
          name: 'updated_by',
          type: 'integer',
          isNullable: true,
        }),
      );

      // Add foreign key constraint
      await queryRunner.createForeignKey(
        'audit_log',
        new TableForeignKey({
          columnNames: ['updated_by'],
          referencedColumnNames: ['id'],
          referencedTableName: 'user',
          onDelete: 'SET NULL',
          onUpdate: 'NO ACTION',
        }),
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable('audit_log');
    const hasUpdatedByColumn = table?.columns.some(
      (column) => column.name === 'updated_by',
    );

    if (hasUpdatedByColumn) {
      // Find and drop the foreign key first
      const foreignKey = table?.foreignKeys.find(
        (fk) => fk.columnNames.indexOf('updated_by') !== -1,
      );
      if (foreignKey) {
        await queryRunner.dropForeignKey('audit_log', foreignKey);
      }

      // Drop the column
      await queryRunner.dropColumn('audit_log', 'updated_by');
    }
  }
}


