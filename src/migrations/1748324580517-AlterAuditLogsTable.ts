import { MigrationInterface, QueryRunner } from "typeorm";

export class AlterAuditLogsTable1748324580517 implements MigrationInterface {
    name = 'AlterAuditLogsTable1748324580517'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "audit_log" ADD "is_read" boolean NOT NULL DEFAULT false`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "audit_log" DROP COLUMN "is_read"`);
    }

}
