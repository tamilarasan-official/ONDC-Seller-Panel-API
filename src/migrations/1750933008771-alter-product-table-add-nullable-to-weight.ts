import { MigrationInterface, QueryRunner } from "typeorm";

export class AlterProductTableAddNullableToWeight1750933008771 implements MigrationInterface {
    name = 'AlterProductTableAddNullableToWeight1750933008771'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "product" ALTER COLUMN "weight" DROP NOT NULL`);
        await queryRunner.query(`ALTER TABLE "product" ALTER COLUMN "weight" DROP DEFAULT`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "product" ALTER COLUMN "weight" SET DEFAULT '0'`);
        await queryRunner.query(`ALTER TABLE "product" ALTER COLUMN "weight" SET NOT NULL`);
    }

}
