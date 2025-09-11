import { MigrationInterface, QueryRunner } from "typeorm";

export class CreateOrderStoreDetailsSettlementTable1756808027429 implements MigrationInterface {
    name = 'CreateOrderStoreDetailsSettlementTable1756808027429'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "store_settlement_details" ("id" SERIAL NOT NULL, "settle_amount" numeric(12,2) NOT NULL, "settlement_type" character varying(50) NOT NULL, "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "settlementId" integer, "storeId" integer, "orderId" integer, CONSTRAINT "UQ_99f8ba5ccd4122536b738caba2b" UNIQUE ("settlementId", "orderId"), CONSTRAINT "PK_dbfa304508c01be6630070c2071" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "store_settlements" ("id" SERIAL NOT NULL, "gross_amount" numeric(12,2) NOT NULL, "settlement_amount" numeric(12,2) NOT NULL, "settlement_status" character varying(50) NOT NULL, "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "storeId" integer, CONSTRAINT "PK_293b2bde4f7ade82708a83833a9" PRIMARY KEY ("id"))`);
        await queryRunner.query(`ALTER TABLE "store_settlement_details" ADD CONSTRAINT "FK_a96b376256034f9fe3a99b2fe76" FOREIGN KEY ("settlementId") REFERENCES "store_settlements"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "store_settlement_details" ADD CONSTRAINT "FK_961c8f3d572432f97dc54f62ac0" FOREIGN KEY ("storeId") REFERENCES "store"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "store_settlement_details" ADD CONSTRAINT "FK_aa5166418d4220248a1d0f66b3f" FOREIGN KEY ("orderId") REFERENCES "order"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "store_settlements" ADD CONSTRAINT "FK_6f1e4903bf06b69248ce1854c22" FOREIGN KEY ("storeId") REFERENCES "store"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "store_settlements" DROP CONSTRAINT "FK_6f1e4903bf06b69248ce1854c22"`);
        await queryRunner.query(`ALTER TABLE "store_settlement_details" DROP CONSTRAINT "FK_aa5166418d4220248a1d0f66b3f"`);
        await queryRunner.query(`ALTER TABLE "store_settlement_details" DROP CONSTRAINT "FK_961c8f3d572432f97dc54f62ac0"`);
        await queryRunner.query(`ALTER TABLE "store_settlement_details" DROP CONSTRAINT "FK_a96b376256034f9fe3a99b2fe76"`);
        await queryRunner.query(`DROP TABLE "store_settlements"`);
        await queryRunner.query(`DROP TABLE "store_settlement_details"`);
    }

}
