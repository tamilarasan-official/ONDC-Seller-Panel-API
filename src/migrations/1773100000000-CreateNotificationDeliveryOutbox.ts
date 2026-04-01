import {
  MigrationInterface,
  QueryRunner,
  Table,
  TableIndex,
} from 'typeorm';

export class CreateNotificationDeliveryOutbox1773100000000
  implements MigrationInterface
{
  public async up(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable('notification_delivery_outbox');
    if (table) {
      return;
    }

    await queryRunner.createTable(
      new Table({
        name: 'notification_delivery_outbox',
        columns: [
          {
            name: 'id',
            type: 'bigint',
            isPrimary: true,
            isGenerated: true,
            generationStrategy: 'increment',
          },
          {
            name: 'reference_id',
            type: 'varchar',
            length: '255',
            isNullable: false,
          },
          {
            name: 'type',
            type: 'varchar',
            length: '50',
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
            length: '20',
            isNullable: false,
            default: `'pending'`,
          },
          {
            name: 'attempts',
            type: 'int',
            isNullable: false,
            default: '0',
          },
          {
            name: 'last_error',
            type: 'text',
            isNullable: true,
          },
          {
            name: 'bullmq_job_id',
            type: 'varchar',
            length: '255',
            isNullable: true,
          },
          {
            name: 'sent_at',
            type: 'timestamptz',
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

    await queryRunner.createIndex(
      'notification_delivery_outbox',
      new TableIndex({
        name: 'UQ_notification_delivery_outbox_type_reference_id',
        columnNames: ['type', 'reference_id'],
        isUnique: true,
      }),
    );

    await queryRunner.createIndex(
      'notification_delivery_outbox',
      new TableIndex({
        name: 'IDX_notification_delivery_outbox_status_created',
        columnNames: ['status', 'created_at'],
      }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('notification_delivery_outbox', true);
  }
}
