import { MigrationInterface, QueryRunner } from "typeorm";

export class AlterAttributeTable1749281451730 implements MigrationInterface {
    name = 'AlterAttributeTable1749281451730'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "variant" ADD "value" character varying(255)`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "variant" DROP COLUMN "value"`);
    }

}
