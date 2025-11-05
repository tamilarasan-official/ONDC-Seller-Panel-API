import { MigrationInterface, QueryRunner, Table, TableForeignKey, TableIndex } from 'typeorm';

export class CreateStoreStatusOverride1762000000004 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable('store_status_override');
    if (table) {
      return; // Table already exists
    }

    await queryRunner.createTable(
      new Table({
        name: 'store_status_override',
        columns: [
          {
            name: 'store_id',
            type: 'integer',
            isPrimary: true,
            isNullable: false,
          },
          {
            name: 'state',
            type: 'text',
            isNullable: false,
          },
          {
            name: 'reason_code',
            type: 'text',
            isNullable: true,
          },
          {
            name: 'note',
            type: 'text',
            isNullable: true,
          },
          {
            name: 'ttl_seconds',
            type: 'integer',
            isNullable: false,
            default: 7200,
          },
          {
            name: 'expires_at',
            type: 'timestamptz',
            isNullable: false,
          },
          {
            name: 'actor_user_id',
            type: 'integer',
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

    // Add check constraint for state
    await queryRunner.query(
      `ALTER TABLE "store_status_override" ADD CONSTRAINT "CHK_store_status_override_state" CHECK (state IN ('ONLINE', 'OFFLINE'))`,
    );

    // Add foreign key to store
    await queryRunner.createForeignKey(
      'store_status_override',
      new TableForeignKey({
        columnNames: ['store_id'],
        referencedTableName: 'store',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
      }),
    );

    // Add foreign key to user (if table exists)
    await queryRunner.query(`
      DO $$
      BEGIN
        IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'user') THEN
          ALTER TABLE "store_status_override" 
          ADD CONSTRAINT "FK_store_status_override_actor_user_id" 
          FOREIGN KEY ("actor_user_id") REFERENCES "user"("id") ON DELETE SET NULL;
        END IF;
      END $$;
    `);

    // Add index on expires_at for cleanup queries
    await queryRunner.createIndex(
      'store_status_override',
      new TableIndex({
        name: 'IDX_store_status_override_expires_at',
        columnNames: ['expires_at'],
      }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('store_status_override', true);
  }
}

