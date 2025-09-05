import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateSettlementsTable1748930285868 implements MigrationInterface {
  name = 'CreateSettlementsTable1748930285868';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "settlement" ("id" SERIAL NOT NULL, "transaction_log_id" character varying(255) NOT NULL, "collector_app_id" character varying(255) NOT NULL, "receiver_app_id" character varying(255) NOT NULL, "state" character varying(255) NOT NULL, "order_recon_status" character varying(255) NOT NULL, "recon_status" character varying(255) NOT NULL, "counter_party" character varying(255) NOT NULL, "amount" numeric(10,2) NOT NULL, "type" character varying(255) NOT NULL, "status" character varying(255) NOT NULL, "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "store_id" integer, "order_id" integer, CONSTRAINT "PK_23997ae6972574beb45af0177ad" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `ALTER TABLE "product" ALTER COLUMN "status" SET DEFAULT true`,
    );
    await queryRunner.query(
      `ALTER TABLE "settlement" ADD CONSTRAINT "FK_ea77193758bad04eddb383c3276" FOREIGN KEY ("store_id") REFERENCES "store"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "settlement" ADD CONSTRAINT "FK_36a50fa6af8934fb3cbc67dedd2" FOREIGN KEY ("order_id") REFERENCES "order"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "settlement" DROP CONSTRAINT "FK_36a50fa6af8934fb3cbc67dedd2"`,
    );
    await queryRunner.query(
      `ALTER TABLE "settlement" DROP CONSTRAINT "FK_ea77193758bad04eddb383c3276"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product" ALTER COLUMN "status" SET DEFAULT false`,
    );
    await queryRunner.query(`DROP TABLE "settlement"`);
  }
}
