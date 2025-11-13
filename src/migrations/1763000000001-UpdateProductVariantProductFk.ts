import { MigrationInterface, QueryRunner, TableColumn, TableForeignKey } from 'typeorm';

const FK_NAME = 'FK_product_variant_product_id';

export class UpdateProductVariantProductFk1763000000001 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable('product_variant');
    if (!table) {
      return;
    }

    const legacyFk = table.foreignKeys.find(
      (fk) => fk.columnNames.length === 1 && fk.columnNames[0] === 'productId',
    );

    if (legacyFk) {
      await queryRunner.dropForeignKey('product_variant', legacyFk);
    }

    const hasCamelCaseColumn = table.columns.some(
      (column) => column.name === 'productId',
    );

    if (hasCamelCaseColumn) {
      await queryRunner.renameColumn('product_variant', 'productId', 'product_id');
    }

    let refreshedTable = table;
    if (hasCamelCaseColumn) {
      refreshedTable =
        (await queryRunner.getTable('product_variant')) ?? refreshedTable;
    }

    const hasSnakeCaseColumn = refreshedTable?.columns.some(
      (column) => column.name === 'product_id',
    );

    if (!hasSnakeCaseColumn) {
      await queryRunner.addColumn(
        'product_variant',
        new TableColumn({
          name: 'product_id',
          type: 'integer',
          isNullable: false,
        }),
      );
    }

    refreshedTable =
      (await queryRunner.getTable('product_variant')) ?? refreshedTable;
    const existingFk = refreshedTable.foreignKeys.find((fk) => fk.name === FK_NAME);
    if (!existingFk) {
      await queryRunner.createForeignKey(
        'product_variant',
        new TableForeignKey({
          name: FK_NAME,
          columnNames: ['product_id'],
          referencedTableName: 'product',
          referencedColumnNames: ['id'],
          onDelete: 'CASCADE',
        }),
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable('product_variant');
    if (!table) {
      return;
    }

    const existingFk = table.foreignKeys.find((fk) => fk.name === FK_NAME);
    if (existingFk) {
      await queryRunner.dropForeignKey('product_variant', existingFk);
    }

    const hasSnakeCaseColumn = table.columns.some(
      (column) => column.name === 'product_id',
    );

    if (hasSnakeCaseColumn) {
      await queryRunner.renameColumn('product_variant', 'product_id', 'productId');
    }

    const refreshedTable =
      (await queryRunner.getTable('product_variant')) ?? table;
    const legacyFk = refreshedTable.foreignKeys.find(
      (fk) => fk.columnNames.length === 1 && fk.columnNames[0] === 'productId',
    );

    if (!legacyFk) {
      await queryRunner.createForeignKey(
        'product_variant',
        new TableForeignKey({
          columnNames: ['productId'],
          referencedTableName: 'product',
          referencedColumnNames: ['id'],
          onDelete: 'CASCADE',
        }),
      );
    }
  }
}


