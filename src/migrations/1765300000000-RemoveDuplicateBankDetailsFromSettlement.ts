import { MigrationInterface, QueryRunner } from 'typeorm';

export class RemoveDuplicateBankDetailsFromSettlement1765300000000 implements MigrationInterface {
  name = 'RemoveDuplicateBankDetailsFromSettlement1765300000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Remove duplicate bank detail fields from store_settlement table
    // These fields are already stored in store_bank_detail table via store relationship
    // We only keep settlement-specific fields: settlement_reference_id, payment_mode, settled_at
    
    await queryRunner.dropColumn('store_settlement', 'beneficiary_name');
    await queryRunner.dropColumn('store_settlement', 'bank_name');
    await queryRunner.dropColumn('store_settlement', 'bank_account_no');
    await queryRunner.dropColumn('store_settlement', 'ifsc_code');
    await queryRunner.dropColumn('store_settlement', 'upi_id');

    console.log('✅ Removed duplicate bank detail fields from store_settlement table');
    console.log('   Kept settlement-specific fields: settlement_reference_id, payment_mode, settled_at');
    console.log('   Bank details will now be accessed via store.bankDetail relationship');
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Re-add the removed columns (for rollback purposes)
    await queryRunner.query(`
      ALTER TABLE "store_settlement" 
      ADD COLUMN "beneficiary_name" varchar(255) NULL,
      ADD COLUMN "bank_name" varchar(255) NULL,
      ADD COLUMN "bank_account_no" varchar(50) NULL,
      ADD COLUMN "ifsc_code" varchar(20) NULL,
      ADD COLUMN "upi_id" varchar(100) NULL
    `);

    console.log('🔄 Re-added bank detail fields to store_settlement table');
  }
}


