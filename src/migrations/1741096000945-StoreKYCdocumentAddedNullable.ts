import { MigrationInterface, QueryRunner } from 'typeorm';

export class StoreKYCdocumentAddedNullable1741096000945
  implements MigrationInterface
{
  name = 'StoreKYCdocumentAddedNullable1741096000945';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "store_kyc_document" ALTER COLUMN "pan_card" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "store_kyc_document" ALTER COLUMN "aadhar_card" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "store_kyc_document" ALTER COLUMN "cancelled_cheque" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "store_kyc_document" ALTER COLUMN "address_proof" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "store_kyc_document" ALTER COLUMN "owner_pan_card" DROP NOT NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "store_kyc_document" ALTER COLUMN "owner_pan_card" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "store_kyc_document" ALTER COLUMN "address_proof" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "store_kyc_document" ALTER COLUMN "cancelled_cheque" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "store_kyc_document" ALTER COLUMN "aadhar_card" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "store_kyc_document" ALTER COLUMN "pan_card" SET NOT NULL`,
    );
  }
}
