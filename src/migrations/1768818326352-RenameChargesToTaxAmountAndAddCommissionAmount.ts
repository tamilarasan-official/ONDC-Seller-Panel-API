import { MigrationInterface, QueryRunner } from "typeorm";

export class RenameChargesToTaxAmountAndAddCommissionAmount1768818326352 implements MigrationInterface {
    name = 'RenameChargesToTaxAmountAndAddCommissionAmount1768818326352'

    public async up(queryRunner: QueryRunner): Promise<void> {
        // Check if charges column exists before renaming
        const chargesExists = await queryRunner.hasColumn("order_settlement", "charges");
        if (chargesExists) {
            // Rename charges column to tax_amount
            await queryRunner.query(`ALTER TABLE "order_settlement" RENAME COLUMN "charges" TO "tax_amount"`);
            console.log('✅ Renamed charges column to tax_amount in order_settlement table');
        }

        // Check if commission_amount column already exists before adding
        const commissionAmountExists = await queryRunner.hasColumn("order_settlement", "commission_amount");
        if (!commissionAmountExists) {
            // Add commission_amount column with same type as tax_amount
            await queryRunner.query(`ALTER TABLE "order_settlement" ADD COLUMN "commission_amount" numeric(12,2) NOT NULL DEFAULT 0`);
            console.log('✅ Added commission_amount column to order_settlement table');
        }
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        // Check if commission_amount column exists before dropping
        const commissionAmountExists = await queryRunner.hasColumn("order_settlement", "commission_amount");
        if (commissionAmountExists) {
            await queryRunner.query(`ALTER TABLE "order_settlement" DROP COLUMN "commission_amount"`);
            console.log('🗑️ Removed commission_amount column from order_settlement table');
        }

        // Check if tax_amount column exists before renaming back
        const taxAmountExists = await queryRunner.hasColumn("order_settlement", "tax_amount");
        if (taxAmountExists) {
            // Rename tax_amount column back to charges
            await queryRunner.query(`ALTER TABLE "order_settlement" RENAME COLUMN "tax_amount" TO "charges"`);
            console.log('✅ Renamed tax_amount column back to charges in order_settlement table');
        }
    }
}






