import { MigrationInterface, QueryRunner } from "typeorm";

export class AddCreatedUpdatedByToStoreSettlement1760016137417 implements MigrationInterface {
    name = 'AddCreatedUpdatedByToStoreSettlement1760016137417'

    public async up(queryRunner: QueryRunner): Promise<void> {
        // Check if created_by column exists
        const createdByExists = await queryRunner.hasColumn("store_settlement", "created_by");
        if (!createdByExists) {
            await queryRunner.query(`ALTER TABLE "store_settlement" ADD COLUMN "created_by" character varying(100)`);
        }

        // Check if updated_by column exists
        const updatedByExists = await queryRunner.hasColumn("store_settlement", "updated_by");
        if (!updatedByExists) {
            await queryRunner.query(`ALTER TABLE "store_settlement" ADD COLUMN "updated_by" character varying(100)`);
        }
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        const createdByExists = await queryRunner.hasColumn("store_settlement", "created_by");
        if (createdByExists) {
            await queryRunner.query(`ALTER TABLE "store_settlement" DROP COLUMN "created_by"`);
        }

        const updatedByExists = await queryRunner.hasColumn("store_settlement", "updated_by");
        if (updatedByExists) {
            await queryRunner.query(`ALTER TABLE "store_settlement" DROP COLUMN "updated_by"`);
        }
    }
}
