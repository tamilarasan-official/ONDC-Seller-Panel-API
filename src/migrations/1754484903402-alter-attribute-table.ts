import { MigrationInterface, QueryRunner } from "typeorm";

export class AlterAttributeTable1754484903402 implements MigrationInterface {
    name = 'AlterAttributeTable1754484903402'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "attribute" ALTER COLUMN "storeId" DROP NOT NULL`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "attribute" ALTER COLUMN "storeId" SET NOT NULL`);
    }

}
