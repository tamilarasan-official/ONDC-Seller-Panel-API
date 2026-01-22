import { MigrationInterface, QueryRunner } from "typeorm";

export class AlterOrderTable1767178293750 implements MigrationInterface {
    name = 'AlterOrderTable1767178293750'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            ALTER TABLE "order"
            ALTER COLUMN "order_code" TYPE character varying USING order_code::text
        `);

        await queryRunner.query(`
            UPDATE "order"
            SET order_code = CONCAT('ORD-', id)
            WHERE order_code IS NULL
        `);

        await queryRunner.query(`
            ALTER TABLE "order"
            ALTER COLUMN "order_code" SET NOT NULL
        `);

        await queryRunner.query(`
            ALTER TABLE "order"
            ADD CONSTRAINT "UQ_order_code" UNIQUE ("order_code")
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "order" DROP CONSTRAINT "UQ_order_code"`);
        await queryRunner.query(`ALTER TABLE "order" ALTER COLUMN "order_code" DROP NOT NULL`);
        await queryRunner.query(`
            ALTER TABLE "order"
            ALTER COLUMN "order_code" TYPE uuid USING order_code::uuid
        `);
    }
}
