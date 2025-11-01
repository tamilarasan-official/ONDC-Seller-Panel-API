import { MigrationInterface, QueryRunner } from 'typeorm';

export class DropUniqueConstraintsForSharing1761480251000
  implements MigrationInterface
{
  name = 'DropUniqueConstraintsForSharing1761480251000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Drop the unique constraints to allow multiple stores to share bank details and KYC documents
    
    // Drop unique constraint on store_bank_detail_id
    await queryRunner.query(
      `ALTER TABLE "store" DROP CONSTRAINT IF EXISTS "REL_e496b30a16beb8b8ea7d365200"`,
    );
    
    // Drop unique constraint on store_kyc_document_id
    await queryRunner.query(
      `ALTER TABLE "store" DROP CONSTRAINT IF EXISTS "REL_546f439a0766f0a8dd57168246"`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Re-add the unique constraints
    // Note: This would fail if any stores currently share bank details or KYC documents
    
    await queryRunner.query(
      `ALTER TABLE "store" ADD CONSTRAINT "REL_e496b30a16beb8b8ea7d365200" UNIQUE ("store_bank_detail_id")`,
    );
    
    await queryRunner.query(
      `ALTER TABLE "store" ADD CONSTRAINT "REL_546f439a0766f0a8dd57168246" UNIQUE ("store_kyc_document_id")`,
    );
  }
}
