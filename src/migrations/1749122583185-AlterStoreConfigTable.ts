import { MigrationInterface, QueryRunner } from 'typeorm';

export class AlterStoreConfigTable1749122583185 implements MigrationInterface {
  name = 'AlterStoreConfigTable1749122583185';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "store_config" ADD "delivery_radius" integer`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "store_config" DROP COLUMN "delivery_radius"`,
    );
  }
}
