import { MigrationInterface, QueryRunner } from "typeorm";

export class AddPreparationTimeFoodTypeInOrder1757595385025 implements MigrationInterface {
    name = 'AddPreparationTimeFoodTypeInOrder1757595385025'

    public async up(queryRunner: QueryRunner): Promise<void> {
            await queryRunner.query(`ALTER TABLE "store_config" ADD "order_preparation_time" character varying(100)`);
            await queryRunner.query(`ALTER TABLE "order" ADD "preparation_time" character varying(100)`);
            await queryRunner.query(`ALTER TABLE "order_item" ADD "product_type" character varying(100)`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "order" DROP COLUMN "preparation_time"`);
        await queryRunner.query(`ALTER TABLE "order_item" DROP COLUMN "product_type"`);
        await queryRunner.query(`ALTER TABLE "store_config" DROP COLUMN "order_preparation_time"`);
    }

}
