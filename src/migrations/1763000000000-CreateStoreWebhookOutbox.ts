import {
  MigrationInterface,
  QueryRunner,
  Table,
  TableForeignKey,
  TableIndex,
} from 'typeorm';

export class CreateStoreWebhookOutbox1763000000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable('store_webhook_outbox');
    if (table) {
      return;
    }

    await queryRunner.createTable(
      new Table({
        name: 'store_webhook_outbox',
        columns: [
          {
            name: 'id',
            type: 'integer',
            isPrimary: true,
            isGenerated: true,
            generationStrategy: 'increment',
          },
          {
            name: 'store_id',
            type: 'integer',
            isNullable: false,
          },
          {
            name: 'endpoint',
            type: 'varchar',
            length: '255',
            isNullable: false,
          },
          {
            name: 'payload',
            type: 'jsonb',
            isNullable: false,
          },
          {
            name: 'status',
            type: 'varchar',
            length: '50',
            isNullable: false,
            default: `'PENDING'`,
          },
          {
            name: 'attempt_count',
            type: 'integer',
            isNullable: false,
            default: '0',
          },
          {
            name: 'scheduled_at',
            type: 'timestamptz',
            isNullable: true,
          },
          {
            name: 'last_attempt_at',
            type: 'timestamptz',
            isNullable: true,
          },
          {
            name: 'last_error',
            type: 'text',
            isNullable: true,
          },
          {
            name: 'created_at',
            type: 'timestamptz',
            isNullable: false,
            default: 'now()',
          },
          {
            name: 'updated_at',
            type: 'timestamptz',
            isNullable: false,
            default: 'now()',
          },
        ],
      }),
      true,
    );

    await queryRunner.query(
      `ALTER TABLE "store_webhook_outbox" ADD CONSTRAINT "CHK_store_webhook_outbox_status" CHECK (status IN ('PENDING', 'IN_PROGRESS', 'FAILED', 'COMPLETED'))`,
    );

    await queryRunner.createForeignKey(
      'store_webhook_outbox',
      new TableForeignKey({
        columnNames: ['store_id'],
        referencedTableName: 'store',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
      }),
    );

    await queryRunner.createIndex(
      'store_webhook_outbox',
      new TableIndex({
        name: 'IDX_store_webhook_outbox_store_id',
        columnNames: ['store_id'],
      }),
    );

    await queryRunner.createIndex(
      'store_webhook_outbox',
      new TableIndex({
        name: 'IDX_store_webhook_outbox_scheduled_at',
        columnNames: ['scheduled_at'],
      }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('store_webhook_outbox', true);
  }
}


