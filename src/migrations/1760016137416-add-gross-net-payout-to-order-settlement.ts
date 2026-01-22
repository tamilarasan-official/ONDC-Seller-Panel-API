import { MigrationInterface, QueryRunner } from "typeorm";

export class AddGrossNetPayoutToOrderSettlement1760016137416 implements MigrationInterface {
    name = 'AddGrossNetPayoutToOrderSettlement1760016137416'

    public async up(queryRunner: QueryRunner): Promise<void> {
        // Check if gross column exists
        const grossExists = await queryRunner.hasColumn("order_settlement", "gross");
        if (!grossExists) {
            await queryRunner.query(`ALTER TABLE "order_settlement" ADD COLUMN "gross" numeric(12,2) NOT NULL DEFAULT 0`);
        }

        // Check if net_payout column exists
        const netPayoutExists = await queryRunner.hasColumn("order_settlement", "net_payout");
        if (!netPayoutExists) {
            await queryRunner.query(`ALTER TABLE "order_settlement" ADD COLUMN "net_payout" numeric(12,2) NOT NULL DEFAULT 0`);
        }
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        const grossExists = await queryRunner.hasColumn("order_settlement", "gross");
        if (grossExists) {
            await queryRunner.query(`ALTER TABLE "order_settlement" DROP COLUMN "gross"`);
        }

        const netPayoutExists = await queryRunner.hasColumn("order_settlement", "net_payout");
        if (netPayoutExists) {
            await queryRunner.query(`ALTER TABLE "order_settlement" DROP COLUMN "net_payout"`);
        }
    }
}
