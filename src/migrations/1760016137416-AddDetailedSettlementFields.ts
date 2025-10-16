import { MigrationInterface, QueryRunner } from "typeorm";

export class AddDetailedSettlementFields1760016137416 implements MigrationInterface {
    name = 'AddDetailedSettlementFields1760016137416'

    public async up(queryRunner: QueryRunner): Promise<void> {
        // Add new detailed settlement fields to order_settlement table
        await queryRunner.query(`
            ALTER TABLE "order_settlement" 
            ADD COLUMN "seller_commission" numeric(12,2) DEFAULT 0.00,
            ADD COLUMN "commission_gst" numeric(12,2) DEFAULT 0.00,
            ADD COLUMN "tcs_amount" numeric(12,2) DEFAULT 0.00
        `);

        // Update existing records to populate the new fields based on current charges
        // We'll calculate these values based on the existing data structure
        await queryRunner.query(`
            UPDATE "order_settlement" 
            SET 
                "seller_commission" = ROUND("charges" * 0.75, 2), -- Approximate 75% of charges as commission
                "commission_gst" = ROUND("charges" * 0.20, 2),    -- Approximate 20% as GST
                "tcs_amount" = ROUND("charges" * 0.05, 2)        -- Approximate 5% as TCS
            WHERE "charges" > 0
        `);

        // Make the new fields NOT NULL after populating them
        await queryRunner.query(`
            ALTER TABLE "order_settlement" 
            ALTER COLUMN "seller_commission" SET NOT NULL,
            ALTER COLUMN "commission_gst" SET NOT NULL,
            ALTER COLUMN "tcs_amount" SET NOT NULL
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        // Remove the new detailed settlement fields
        await queryRunner.query(`
            ALTER TABLE "order_settlement" 
            DROP COLUMN "seller_commission",
            DROP COLUMN "commission_gst",
            DROP COLUMN "tcs_amount"
        `);
    }
}
