import { MigrationInterface, QueryRunner } from "typeorm";

export class CreateOrderSettlementsTable1760016137415 implements MigrationInterface {
    name = 'CreateOrderSettlementsTable1760016137415'

    public async up(queryRunner: QueryRunner): Promise<void> {
        // Check if order_settlement table exists
        const tableExists = await queryRunner.hasTable("order_settlement");
        
        if (!tableExists) {
            await queryRunner.query(`CREATE TABLE "order_settlement" ("id" SERIAL NOT NULL, "payment_type" character varying(255) NOT NULL, "settled_by_type" "public"."order_settlement_settled_by_type_enum" NOT NULL, "charges" numeric(12,2) NOT NULL, "gross" numeric(12,2) NOT NULL, "net_payout" numeric(12,2) NOT NULL, "settled_by" character varying(255) NOT NULL, "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "orderId" integer NOT NULL, CONSTRAINT "PK_e0067e243ab0a4b55b6b673bd85" PRIMARY KEY ("id"))`);
            await queryRunner.query(`ALTER TABLE "order_settlement" ADD CONSTRAINT "FK_6568a39f4d77382280b02205433" FOREIGN KEY ("orderId") REFERENCES "order"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        }
        
        // Check if store_settlement table exists
        const storeSettlementExists = await queryRunner.hasTable("store_settlement");
        if (storeSettlementExists) {
            await queryRunner.query(`ALTER TABLE "store_settlement" ADD COLUMN IF NOT EXISTS "created_by" character varying(100)`);
            await queryRunner.query(`ALTER TABLE "store_settlement" ADD COLUMN IF NOT EXISTS "updated_by" character varying(100)`);
        }
        
        // Check if store_settlement_detail table exists
        const storeSettlementDetailExists = await queryRunner.hasTable("store_settlement_detail");
        if (!storeSettlementDetailExists) {
            await queryRunner.query(`CREATE TABLE "store_settlement_detail" ("id" SERIAL NOT NULL, "settle_amount" numeric(12,2) NOT NULL, "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "settlementId" integer, "orderId" integer, CONSTRAINT "UQ_184ff2edbd13eda54dd3e1bc54e" UNIQUE ("settlementId", "orderId"), CONSTRAINT "PK_7dd92c0774dc75fba123900a899" PRIMARY KEY ("id"))`);
        }
        
        if (!storeSettlementExists) {
            await queryRunner.query(`CREATE TABLE "store_settlement" ("id" SERIAL NOT NULL, "gross_amount" numeric(12,2) NOT NULL, "settlement_amount" numeric(12,2) NOT NULL, "settlement_status" character varying(50) NOT NULL DEFAULT 'draft', "settlement_type" character varying(50) NOT NULL, "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "storeId" integer, CONSTRAINT "PK_db90cc65fc31e81d4edd41b83d9" PRIMARY KEY ("id"))`);
        }
        
        if (!storeSettlementDetailExists) {
            await queryRunner.query(`ALTER TABLE "store_settlement_detail" ADD CONSTRAINT "FK_bb7e2c6ac58e7054931cee3d916" FOREIGN KEY ("settlementId") REFERENCES "store_settlement"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
            await queryRunner.query(`ALTER TABLE "store_settlement_detail" ADD CONSTRAINT "FK_02a029fb9817c7c9ce6f9d17aaf" FOREIGN KEY ("orderId") REFERENCES "order"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        }
        
        if (!storeSettlementExists) {
            await queryRunner.query(`ALTER TABLE "store_settlement" ADD CONSTRAINT "FK_d75bc404b34770a98a04c1e369a" FOREIGN KEY ("storeId") REFERENCES "store"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        }
        
        // Add settled_status column if it doesn't exist
        const settledStatusExists = await queryRunner.hasColumn("order_settlement", "settled_status");
        if (!settledStatusExists) {
            await queryRunner.query(`ALTER TABLE "order_settlement" ADD "settled_status" character varying(255) NOT NULL DEFAULT 'pending'`);
        }
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "order_settlement" DROP CONSTRAINT "FK_6568a39f4d77382280b02205433"`);
        await queryRunner.query(`DROP TABLE "order_settlement"`);
        await queryRunner.query(`ALTER TABLE "store_settlement" DROP COLUMN "updated_by"`);
        await queryRunner.query(`ALTER TABLE "store_settlement" DROP COLUMN "created_by"`);
        await queryRunner.query(`ALTER TABLE "store_settlement" DROP CONSTRAINT "FK_d75bc404b34770a98a04c1e369a"`);
        await queryRunner.query(`ALTER TABLE "store_settlement_detail" DROP CONSTRAINT "FK_02a029fb9817c7c9ce6f9d17aaf"`);
        await queryRunner.query(`ALTER TABLE "store_settlement_detail" DROP CONSTRAINT "FK_bb7e2c6ac58e7054931cee3d916"`);
        await queryRunner.query(`DROP TABLE "store_settlement"`);
        await queryRunner.query(`DROP TABLE "store_settlement_detail"`);
        await queryRunner.query(`ALTER TABLE "order_settlement" DROP COLUMN "settled_status"`);
    }

}
