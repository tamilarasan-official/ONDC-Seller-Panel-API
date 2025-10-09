import { MigrationInterface, QueryRunner } from "typeorm";

export class AddOrderCommissionPercentageToStoreConfig1758906524369 implements MigrationInterface {
    name = 'AddOrderCommissionPercentageToStoreConfig1758906524369'

    public async up(queryRunner: QueryRunner): Promise<void> {
        // Add order commission percentage to store config
        await queryRunner.query(`ALTER TABLE "store_config" ADD "order_commission_percentage" numeric(5,2) NOT NULL DEFAULT '0'`);
        
        // Add preparation time to invoice
        await queryRunner.query(`ALTER TABLE "invoice" ADD "preparation_time" character varying(100)`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        // Remove preparation time from invoice
        await queryRunner.query(`ALTER TABLE "invoice" DROP COLUMN "preparation_time"`);
        
        // Remove order commission percentage from store config
        await queryRunner.query(`ALTER TABLE "store_config" DROP COLUMN "order_commission_percentage"`);
    }

}
