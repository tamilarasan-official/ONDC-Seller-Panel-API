import { MigrationInterface, QueryRunner } from "typeorm";

export class UserTable1751684748745 implements MigrationInterface {
    name = 'UserTable1751684748745'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "user" ADD "plain_password" text`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "user" DROP COLUMN "plain_password"`);
    }

}
