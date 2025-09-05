import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateStoreDeliveryChargesTable1742198657789
  implements MigrationInterface
{
  name = 'CreateStoreDeliveryChargesTable1742198657789';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "store_delivery_charge" ("id" SERIAL NOT NULL, "amount" numeric(10,2), "state" character varying(255), "city" character varying(255), "minimum" integer, "maximum" integer, "deliveryChargeTypeId" integer, CONSTRAINT "PK_ada8f61c85431b26de2055e2d20" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "store_delivery_charge_type" ("id" SERIAL NOT NULL, "delivery_charge_type_id" integer NOT NULL, "is_threshold" boolean NOT NULL DEFAULT false, "threshold_amount" numeric(10,2), CONSTRAINT "PK_dd493998178c90b9ab87ef3d70e" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `ALTER TABLE "store" ADD "store_delivery_charge_type_id" integer`,
    );
    await queryRunner.query(
      `ALTER TABLE "store" ADD CONSTRAINT "UQ_11d2d9969e4ecb944da7e19463e" UNIQUE ("store_delivery_charge_type_id")`,
    );
    await queryRunner.query(
      `ALTER TABLE "store_delivery_charge" ADD CONSTRAINT "FK_4b79bd0f09b1b416cd5908d47e3" FOREIGN KEY ("deliveryChargeTypeId") REFERENCES "store_delivery_charge_type"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "store" ADD CONSTRAINT "FK_11d2d9969e4ecb944da7e19463e" FOREIGN KEY ("store_delivery_charge_type_id") REFERENCES "store_delivery_charge_type"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "store" DROP CONSTRAINT "FK_11d2d9969e4ecb944da7e19463e"`,
    );
    await queryRunner.query(
      `ALTER TABLE "store_delivery_charge" DROP CONSTRAINT "FK_4b79bd0f09b1b416cd5908d47e3"`,
    );
    await queryRunner.query(
      `ALTER TABLE "store" DROP CONSTRAINT "UQ_11d2d9969e4ecb944da7e19463e"`,
    );
    await queryRunner.query(
      `ALTER TABLE "store" DROP COLUMN "store_delivery_charge_type_id"`,
    );
    await queryRunner.query(`DROP TABLE "store_delivery_charge_type"`);
    await queryRunner.query(`DROP TABLE "store_delivery_charge"`);
  }
}
