import { MigrationInterface, QueryRunner, Table, TableForeignKey, TableIndex } from 'typeorm';

export class CreateStoreOperationalState1762000000005 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable('store_operational_state');
    if (table) {
      return; // Table already exists
    }

    await queryRunner.createTable(
      new Table({
        name: 'store_operational_state',
        columns: [
          {
            name: 'store_id',
            type: 'integer',
            isPrimary: true,
            isNullable: false,
          },
          {
            name: 'effective_status',
            type: 'text',
            isNullable: false,
          },
          {
            name: 'next_change_at',
            type: 'timestamptz',
            isNullable: true,
          },
          {
            name: 'computed_at',
            type: 'timestamptz',
            isNullable: false,
            default: 'now()',
          },
        ],
      }),
      true,
    );

    // Add check constraint for effective_status
    await queryRunner.query(
      `ALTER TABLE "store_operational_state" ADD CONSTRAINT "CHK_store_operational_state_effective_status" CHECK (effective_status IN ('OPEN', 'TEMP_CLOSED', 'CLOSED_BY_SCHEDULE', 'CLOSED'))`,
    );

    // Add foreign key to store
    await queryRunner.createForeignKey(
      'store_operational_state',
      new TableForeignKey({
        columnNames: ['store_id'],
        referencedTableName: 'store',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
      }),
    );

    // Add index on effective_status
    await queryRunner.createIndex(
      'store_operational_state',
      new TableIndex({
        name: 'IDX_store_operational_state_effective_status',
        columnNames: ['effective_status'],
      }),
    );

    // Add index on next_change_at
    await queryRunner.createIndex(
      'store_operational_state',
      new TableIndex({
        name: 'IDX_store_operational_state_next_change_at',
        columnNames: ['next_change_at'],
      }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('store_operational_state', true);
  }
}

