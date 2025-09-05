import { MigrationInterface, QueryRunner } from 'typeorm';

export class AlterIconsDatatype1744369602429 implements MigrationInterface {
  name = 'AlterIconsDatatype1744369602429';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "product_image" DROP COLUMN "image"`);
    await queryRunner.query(`ALTER TABLE "product_image" ADD "image" text`);
    await queryRunner.query(
      `ALTER TABLE "product_categorized_detail" DROP COLUMN "back_image"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_categorized_detail" ADD "back_image" text`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_variant" DROP COLUMN "image"`,
    );
    await queryRunner.query(`ALTER TABLE "product_variant" ADD "image" text`);
    await queryRunner.query(
      `ALTER TABLE "product_customization" DROP COLUMN "image"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_customization" ADD "image" text`,
    );
    await queryRunner.query(
      `ALTER TABLE "product" DROP COLUMN "thumbnail_image"`,
    );
    await queryRunner.query(`ALTER TABLE "product" ADD "thumbnail_image" text`);
    await queryRunner.query(`ALTER TABLE "product" DROP COLUMN "meta_image"`);
    await queryRunner.query(`ALTER TABLE "product" ADD "meta_image" text`);
    await queryRunner.query(
      `ALTER TABLE "product_category" DROP COLUMN "icon"`,
    );
    await queryRunner.query(`ALTER TABLE "product_category" ADD "icon" text`);
    await queryRunner.query(`ALTER TABLE "category" DROP COLUMN "icon"`);
    await queryRunner.query(`ALTER TABLE "category" ADD "icon" text`);
    await queryRunner.query(`ALTER TABLE "store" DROP COLUMN "logo"`);
    await queryRunner.query(`ALTER TABLE "store" ADD "logo" text`);
    await queryRunner.query(
      `ALTER TABLE "store_kyc_document" DROP COLUMN "pan_card"`,
    );
    await queryRunner.query(
      `ALTER TABLE "store_kyc_document" ADD "pan_card" text`,
    );
    await queryRunner.query(
      `ALTER TABLE "store_kyc_document" DROP COLUMN "aadhar_card"`,
    );
    await queryRunner.query(
      `ALTER TABLE "store_kyc_document" ADD "aadhar_card" text`,
    );
    await queryRunner.query(
      `ALTER TABLE "store_kyc_document" DROP COLUMN "cancelled_cheque"`,
    );
    await queryRunner.query(
      `ALTER TABLE "store_kyc_document" ADD "cancelled_cheque" text`,
    );
    await queryRunner.query(
      `ALTER TABLE "store_kyc_document" DROP COLUMN "address_proof"`,
    );
    await queryRunner.query(
      `ALTER TABLE "store_kyc_document" ADD "address_proof" text`,
    );
    await queryRunner.query(
      `ALTER TABLE "store_kyc_document" DROP COLUMN "owner_pan_card"`,
    );
    await queryRunner.query(
      `ALTER TABLE "store_kyc_document" ADD "owner_pan_card" text`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "store_kyc_document" DROP COLUMN "owner_pan_card"`,
    );
    await queryRunner.query(
      `ALTER TABLE "store_kyc_document" ADD "owner_pan_card" character varying(255)`,
    );
    await queryRunner.query(
      `ALTER TABLE "store_kyc_document" DROP COLUMN "address_proof"`,
    );
    await queryRunner.query(
      `ALTER TABLE "store_kyc_document" ADD "address_proof" character varying(255)`,
    );
    await queryRunner.query(
      `ALTER TABLE "store_kyc_document" DROP COLUMN "cancelled_cheque"`,
    );
    await queryRunner.query(
      `ALTER TABLE "store_kyc_document" ADD "cancelled_cheque" character varying(255)`,
    );
    await queryRunner.query(
      `ALTER TABLE "store_kyc_document" DROP COLUMN "aadhar_card"`,
    );
    await queryRunner.query(
      `ALTER TABLE "store_kyc_document" ADD "aadhar_card" character varying(255)`,
    );
    await queryRunner.query(
      `ALTER TABLE "store_kyc_document" DROP COLUMN "pan_card"`,
    );
    await queryRunner.query(
      `ALTER TABLE "store_kyc_document" ADD "pan_card" character varying(255)`,
    );
    await queryRunner.query(`ALTER TABLE "store" DROP COLUMN "logo"`);
    await queryRunner.query(
      `ALTER TABLE "store" ADD "logo" character varying(255)`,
    );
    await queryRunner.query(`ALTER TABLE "category" DROP COLUMN "icon"`);
    await queryRunner.query(
      `ALTER TABLE "category" ADD "icon" character varying(255)`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_category" DROP COLUMN "icon"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_category" ADD "icon" character varying(255)`,
    );
    await queryRunner.query(`ALTER TABLE "product" DROP COLUMN "meta_image"`);
    await queryRunner.query(
      `ALTER TABLE "product" ADD "meta_image" character varying(255)`,
    );
    await queryRunner.query(
      `ALTER TABLE "product" DROP COLUMN "thumbnail_image"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product" ADD "thumbnail_image" character varying(255)`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_customization" DROP COLUMN "image"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_customization" ADD "image" character varying(255)`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_variant" DROP COLUMN "image"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_variant" ADD "image" character varying(255)`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_categorized_detail" DROP COLUMN "back_image"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_categorized_detail" ADD "back_image" character varying(255)`,
    );
    await queryRunner.query(`ALTER TABLE "product_image" DROP COLUMN "image"`);
    await queryRunner.query(
      `ALTER TABLE "product_image" ADD "image" character varying(255) NOT NULL`,
    );
  }
}
