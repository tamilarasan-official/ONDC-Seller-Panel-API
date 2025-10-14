import { MigrationInterface, QueryRunner } from 'typeorm';

export class FixAddressRelationshipsAndAddSnapshots1758906524370 implements MigrationInterface {
  name = 'FixAddressRelationshipsAndAddSnapshots1758906524370';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Add address snapshot columns to order table
    await queryRunner.query(`
      ALTER TABLE "order" 
      ADD COLUMN "billing_address_snapshot" jsonb NOT NULL DEFAULT '{}',
      ADD COLUMN "shipping_address_snapshot" jsonb NOT NULL DEFAULT '{}'
    `);

    // Note: Existing orders will have empty snapshots - new orders will populate these fields

    // Remove unique constraint on shipping_address_id to allow address reuse
    await queryRunner.query(`
      ALTER TABLE "order" 
      DROP CONSTRAINT IF EXISTS "REL_19b0c6293443d1b464f604c331"
    `);

    // Change onDelete behavior for shipping address relationship
    await queryRunner.query(`
      ALTER TABLE "order" 
      DROP CONSTRAINT IF EXISTS "FK_order_shipping_address"
    `);

    await queryRunner.query(`
      ALTER TABLE "order" 
      ADD CONSTRAINT "FK_order_shipping_address" 
      FOREIGN KEY ("shipping_address_id") 
      REFERENCES "customer_shipping_address"("id") 
      ON DELETE RESTRICT
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Remove address snapshot columns
    await queryRunner.query(`
      ALTER TABLE "order" 
      DROP COLUMN IF EXISTS "billing_address_snapshot",
      DROP COLUMN IF EXISTS "shipping_address_snapshot"
    `);

    // Re-add unique constraint (this might fail if duplicate data exists)
    await queryRunner.query(`
      ALTER TABLE "order" 
      ADD CONSTRAINT "REL_19b0c6293443d1b464f604c331" 
      UNIQUE ("shipping_address_id")
    `);

    // Restore original foreign key constraint
    await queryRunner.query(`
      ALTER TABLE "order" 
      DROP CONSTRAINT IF EXISTS "FK_order_shipping_address"
    `);

    await queryRunner.query(`
      ALTER TABLE "order" 
      ADD CONSTRAINT "FK_order_shipping_address" 
      FOREIGN KEY ("shipping_address_id") 
      REFERENCES "customer_shipping_address"("id") 
      ON DELETE CASCADE
    `);
  }
}
