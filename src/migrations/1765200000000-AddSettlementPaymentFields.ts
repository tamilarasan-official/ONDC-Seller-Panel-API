import { MigrationInterface, QueryRunner, TableColumn } from 'typeorm';

export class AddSettlementPaymentFields1765200000000 implements MigrationInterface {
  name = 'AddSettlementPaymentFields1765200000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Add payment details fields to store_settlement table
    await queryRunner.addColumns('store_settlement', [
      new TableColumn({
        name: 'settlement_reference_id',
        type: 'varchar',
        length: '100',
        isNullable: true,
        comment: 'Transaction reference ID (e.g., SN001)',
      }),
      new TableColumn({
        name: 'payment_mode',
        type: 'varchar',
        length: '20',
        isNullable: true,
        comment: 'Payment mode: NEFT, RTGS, IMPS, UPI',
      }),
      new TableColumn({
        name: 'beneficiary_name',
        type: 'varchar',
        length: '255',
        isNullable: true,
        comment: 'Beneficiary account holder name',
      }),
      new TableColumn({
        name: 'bank_name',
        type: 'varchar',
        length: '255',
        isNullable: true,
        comment: 'Bank name for settlement',
      }),
      new TableColumn({
        name: 'bank_account_no',
        type: 'varchar',
        length: '50',
        isNullable: true,
        comment: 'Bank account number',
      }),
      new TableColumn({
        name: 'ifsc_code',
        type: 'varchar',
        length: '20',
        isNullable: true,
        comment: 'Bank IFSC code',
      }),
      new TableColumn({
        name: 'upi_id',
        type: 'varchar',
        length: '100',
        isNullable: true,
        comment: 'UPI ID for UPI payments',
      }),
      new TableColumn({
        name: 'settled_at',
        type: 'timestamp',
        isNullable: true,
        comment: 'Timestamp when settlement was marked as settled',
      }),
    ]);

    console.log('✅ Added settlement payment fields to store_settlement table');
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Remove the added columns
    await queryRunner.dropColumn('store_settlement', 'settlement_reference_id');
    await queryRunner.dropColumn('store_settlement', 'payment_mode');
    await queryRunner.dropColumn('store_settlement', 'beneficiary_name');
    await queryRunner.dropColumn('store_settlement', 'bank_name');
    await queryRunner.dropColumn('store_settlement', 'bank_account_no');
    await queryRunner.dropColumn('store_settlement', 'ifsc_code');
    await queryRunner.dropColumn('store_settlement', 'upi_id');
    await queryRunner.dropColumn('store_settlement', 'settled_at');

    console.log('🗑️ Removed settlement payment fields from store_settlement table');
  }
}
