import { MigrationInterface, QueryRunner, Table, TableForeignKey, TableIndex } from 'typeorm';

export class CreateUserLoginSessionTable1770279168820 implements MigrationInterface {
  name = 'CreateUserLoginSessionTable1770279168820';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(
      new Table({
        name: 'user_login_session',
        columns: [
          {
            name: 'id',
            type: 'SERIAL',
            isPrimary: true,
          },
          {
            name: 'userId',
            type: 'integer',
            isNullable: false,
          },
          {
            name: 'device_type',
            type: 'varchar',
            length: '20',
            isNullable: false,
          },
          {
            name: 'device_id',
            type: 'varchar',
            length: '255',
            isNullable: true,
          },
          {
            name: 'app_version',
            type: 'varchar',
            length: '50',
            isNullable: true,
          },
          {
            name: 'version_code',
            type: 'int',
            isNullable: true,
          },
          {
            name: 'user_agent',
            type: 'text',
            isNullable: true,
          },
          {
            name: 'platform',
            type: 'varchar',
            length: '100',
            isNullable: true,
          },
          {
            name: 'ip_address',
            type: 'varchar',
            length: '45',
            isNullable: true,
          },
          {
            name: 'is_active',
            type: 'boolean',
            default: true,
          },
          {
            name: 'last_active_at',
            type: 'timestamp',
            isNullable: true,
          },
          {
            name: 'created_at',
            type: 'timestamp',
            default: 'now()',
          },
          {
            name: 'updated_at',
            type: 'timestamp',
            default: 'now()',
          },
        ],
      }),
      true,
    );

    // Add foreign key
    await queryRunner.createForeignKey(
      'user_login_session',
      new TableForeignKey({
        columnNames: ['userId'],
        referencedColumnNames: ['id'],
        referencedTableName: 'user',
        onDelete: 'CASCADE',
        onUpdate: 'NO ACTION',
      }),
    );

    // Add indexes
    await queryRunner.createIndex(
      'user_login_session',
      new TableIndex({
        name: 'idx_user_login_session_user_active',
        columnNames: ['userId', 'is_active'],
      }),
    );

    await queryRunner.createIndex(
      'user_login_session',
      new TableIndex({
        name: 'idx_user_login_session_device',
        columnNames: ['userId', 'device_id', 'device_type'],
      }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable('user_login_session');
    if (table) {
      // Drop foreign keys
      const foreignKeys = table.foreignKeys;
      for (const fk of foreignKeys) {
        await queryRunner.dropForeignKey('user_login_session', fk);
      }

      // Drop indexes
      const indexes = table.indices;
      for (const index of indexes) {
        await queryRunner.dropIndex('user_login_session', index);
      }

      // Drop table
      await queryRunner.dropTable('user_login_session');
    }
  }
}


