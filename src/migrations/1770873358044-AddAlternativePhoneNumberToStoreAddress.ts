import { MigrationInterface, QueryRunner, TableColumn } from 'typeorm';

export class AddAlternativePhoneNumberToStoreAddress1770873358044
    implements MigrationInterface {
    name = 'AddAlternativePhoneNumberToStoreAddress1770873358044';

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.addColumn(
            'store_address',
            new TableColumn({
                name: 'alternative_phone_number',
                type: 'varchar',
                length: '20',
                isNullable: true,
                comment: 'Optional alternative phone number for the store address',
            }),
        );
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.dropColumn('store_address', 'alternative_phone_number');
    }
}
