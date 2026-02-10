import { MigrationInterface, QueryRunner, TableColumn } from 'typeorm';

export class AddCompanyCodeAndBankCodeToOrganization1770300000000
  implements MigrationInterface
{
  name = 'AddCompanyCodeAndBankCodeToOrganization1770300000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.addColumns('organization', [
      new TableColumn({
        name: 'company_code',
        type: 'varchar',
        length: '255',
        isNullable: true,
      }),
      new TableColumn({
        name: 'bank_code',
        type: 'varchar',
        length: '255',
        isNullable: true,
      }),
    ]);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropColumn('organization', 'bank_code');
    await queryRunner.dropColumn('organization', 'company_code');
  }
}








