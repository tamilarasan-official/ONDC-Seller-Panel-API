import { MigrationInterface, QueryRunner, Table, TableForeignKey, TableIndex } from 'typeorm';

export class CreateStoreOutboxEvents1762000000006 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable('store_outbox_events');
    if (table) {
      return; // Table already exists
    }

    await queryRunner.createTable(
      new Table({
        name: 'store_outbox_events',
        columns: [
          {
            name: 'id',
            type: 'uuid',
            isPrimary: true,
            default: 'gen_random_uuid()',
            isNullable: false,
          },
          {
            name: 'store_id',
            type: 'integer',
            isNullable: false,
          },
          {
            name: 'type',
            type: 'text',
            isNullable: false,
          },
          {
            name: 'payload',
            type: 'jsonb',
            isNullable: false,
          },
          {
            name: 'created_at',
            type: 'timestamptz',
            isNullable: false,
            default: 'now()',
          },
          {
            name: 'processed_at',
            type: 'timestamptz',
            isNullable: true,
          },
        ],
      }),
      true,
    );

    // Add foreign key to store
    await queryRunner.createForeignKey(
      'store_outbox_events',
      new TableForeignKey({
        columnNames: ['store_id'],
        referencedTableName: 'store',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
      }),
    );

    // Add index on processed_at (nulls first for unprocessed events)
    await queryRunner.createIndex(
      'store_outbox_events',
      new TableIndex({
        name: 'IDX_store_outbox_events_processed_at',
        columnNames: ['processed_at'],
      }),
    );

    // Add composite index on (store_id, type, created_at)
    await queryRunner.createIndex(
      'store_outbox_events',
      new TableIndex({
        name: 'IDX_store_outbox_events_store_type_created',
        columnNames: ['store_id', 'type', 'created_at'],
      }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('store_outbox_events', true);
  }
}

