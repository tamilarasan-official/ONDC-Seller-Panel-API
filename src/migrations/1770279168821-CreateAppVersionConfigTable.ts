import { MigrationInterface, QueryRunner, Table, TableIndex, TableUnique } from 'typeorm';

export class CreateAppVersionConfigTable1770279168821 implements MigrationInterface {
  name = 'CreateAppVersionConfigTable1770279168821';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(
      new Table({
        name: 'app_version_config',
        columns: [
          {
            name: 'id',
            type: 'SERIAL',
            isPrimary: true,
          },
          {
            name: 'platform',
            type: 'varchar',
            length: '20',
            isNullable: false,
          },
          {
            name: 'minimum_version',
            type: 'varchar',
            length: '50',
            isNullable: false,
          },
          {
            name: 'minimum_version_code',
            type: 'int',
            isNullable: false,
          },
          {
            name: 'force_update',
            type: 'boolean',
            default: false,
          },
          {
            name: 'update_message',
            type: 'text',
            isNullable: true,
          },
          {
            name: 'update_url',
            type: 'varchar',
            length: '255',
            isNullable: true,
          },
          {
            name: 'is_active',
            type: 'boolean',
            default: true,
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

    // Add index
    await queryRunner.createIndex(
      'app_version_config',
      new TableIndex({
        name: 'idx_app_version_config_platform_active',
        columnNames: ['platform', 'is_active'],
      }),
    );

    // Note: PostgreSQL doesn't support WHERE clause in unique constraints
    // We'll enforce "only one active config per platform" at application level
    // or use a partial unique index (requires PostgreSQL 9.5+)
    // For now, we rely on application logic to ensure only one active config per platform
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable('app_version_config');
    if (table) {
      // Drop unique constraints
      const uniqueConstraints = table.uniques;
      for (const uq of uniqueConstraints) {
        await queryRunner.dropUniqueConstraint('app_version_config', uq);
      }

      // Drop indexes
      const indexes = table.indices;
      for (const index of indexes) {
        await queryRunner.dropIndex('app_version_config', index);
      }

      // Drop table
      await queryRunner.dropTable('app_version_config');
    }
  }
}

