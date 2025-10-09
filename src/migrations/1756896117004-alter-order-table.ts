import { MigrationInterface, QueryRunner } from "typeorm";

export class AlterOrderTable1756896117004 implements MigrationInterface {
    name = 'AlterOrderTable1756896117004'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "order_item" ADD "return_window" integer NOT NULL DEFAULT '0'`);
        await queryRunner.query(`ALTER TABLE "order_item" ADD "is_returnable" boolean NOT NULL DEFAULT false`);
        await queryRunner.query(`ALTER TABLE "order_item" ADD "is_cancellable" boolean NOT NULL DEFAULT false`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "order_item" DROP COLUMN "is_cancellable"`);
        await queryRunner.query(`ALTER TABLE "order_item" DROP COLUMN "is_returnable"`);
        await queryRunner.query(`ALTER TABLE "order_item" DROP COLUMN "return_window"`);
    }

}
