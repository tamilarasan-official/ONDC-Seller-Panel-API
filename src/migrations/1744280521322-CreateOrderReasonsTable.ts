import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateOrderReasonsTable1744280521322
  implements MigrationInterface
{
  name = 'CreateOrderReasonsTable1744280521322';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "order_return_reason" ("id" SERIAL NOT NULL, "code" character varying(11) NOT NULL, "reason" character varying(510) NOT NULL, CONSTRAINT "PK_f5d98838ab50b616e30b488755d" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "order_cancel_reason" ("id" SERIAL NOT NULL, "code" character varying(11) NOT NULL, "reason" character varying(510) NOT NULL, "is_rto" boolean NOT NULL DEFAULT false, "is_part_cancel" boolean NOT NULL DEFAULT false, "cancelled_by" character varying(255), CONSTRAINT "PK_96536ac6ca78d4c4203fa3f426d" PRIMARY KEY ("id"))`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "order_cancel_reason"`);
    await queryRunner.query(`DROP TABLE "order_return_reason"`);
  }
}
