import { MigrationInterface, QueryRunner, Table, TableForeignKey, TableIndex } from 'typeorm';

export class CreateStoreShiprocketPickup1771000000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable('store_shiprocket_pickup');
    if (table) {
      return;
    }

    await queryRunner.createTable(
      new Table({
        name: 'store_shiprocket_pickup',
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
            isUnique: true,
          },
          {
            name: 'shiprocket_pickup_id',
            type: 'integer',
            isNullable: false,
          },
          {
            name: 'shiprocket_pickup_code',
            type: 'varchar',
            length: '50',
            isNullable: false,
          },
          {
            name: 'shiprocket_company_id',
            type: 'integer',
            isNullable: false,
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

    await queryRunner.createForeignKey(
      'store_shiprocket_pickup',
      new TableForeignKey({
        columnNames: ['store_id'],
        referencedTableName: 'store',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
      }),
    );

    await queryRunner.createIndex(
      'store_shiprocket_pickup',
      new TableIndex({
        name: 'UQ_store_shiprocket_pickup_store_id',
        columnNames: ['store_id'],
        isUnique: true,
      }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('store_shiprocket_pickup', true);
  }
}
