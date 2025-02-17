import { MigrationInterface, QueryRunner } from "typeorm";

export class CreateStoresTables1739786960063 implements MigrationInterface {
    name = 'CreateStoresTables1739786960063'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "store_address" ("id" SERIAL NOT NULL, "phone_number" character varying(20) NOT NULL, "email" character varying(255) NOT NULL, "address1" character varying(255) NOT NULL, "address2" character varying(255) NOT NULL, "address3" character varying(255) NOT NULL, "city" character varying(100) NOT NULL, "state" character varying(100) NOT NULL, "pincode" character varying(20) NOT NULL, "country" character varying(100) NOT NULL, "formatted_address" text NOT NULL, "latitude" numeric(10,8) NOT NULL, "longitude" numeric(11,8) NOT NULL, CONSTRAINT "PK_f3eb3afc763da3076e80e2459dd" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "store_bank_detail" ("id" SERIAL NOT NULL, "account_number" character varying(255) NOT NULL, "account_holder_name" character varying(255) NOT NULL, "bank_name" character varying(255) NOT NULL, "branch_name" character varying(255) NOT NULL, "address" text NOT NULL, "ifsc_code" character varying(255) NOT NULL, "pan_number" character varying(255) NOT NULL, "upi_id" character varying(255), CONSTRAINT "PK_30a69e2f9a4c9031a55ae221eac" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "store_kyc_document" ("id" SERIAL NOT NULL, "pan_card" character varying(255) NOT NULL, "aadhar_card" character varying(255) NOT NULL, "cancelled_cheque" character varying(255) NOT NULL, "address_proof" character varying(255) NOT NULL, "owner_pan_card" character varying(255) NOT NULL, CONSTRAINT "PK_68f7e50c36ee7bd77ad3ae15447" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "store_available_day" ("id" SERIAL NOT NULL, "storeId" integer, "dayId" integer, CONSTRAINT "PK_c74e77e69a69270529589eab971" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "store_timing" ("id" SERIAL NOT NULL, "opening_time" character varying(255) NOT NULL, "closing_time" character varying(255) NOT NULL, CONSTRAINT "PK_46260ba03711db1188f9a8de90b" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "store_holiday" ("id" SERIAL NOT NULL, "date" date NOT NULL, "storeId" integer, CONSTRAINT "PK_922fc1ddd7e947e6a60b2e1530d" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "store_online_payment_method" ("id" SERIAL NOT NULL, "method" character varying(255) NOT NULL, "storeId" integer, CONSTRAINT "PK_7c8f6d91de3ca8528b2e1ee3352" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "store_config_pincode" ("id" SERIAL NOT NULL, "pincode" character varying(255) NOT NULL, "pincodesId" integer, CONSTRAINT "PK_77ec3c4aa2dcc05990289c0e25b" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "store_config" ("id" SERIAL NOT NULL, "is_ondc_enabled" boolean NOT NULL DEFAULT false, "is_auto_invoice" boolean NOT NULL DEFAULT false, "is_gst_inclusive" boolean NOT NULL DEFAULT false, "is_stock_check" boolean NOT NULL DEFAULT false, "is_pickup_available" boolean NOT NULL DEFAULT false, "minimum_purchase_amount" numeric(10,2) NOT NULL DEFAULT '0', "delivery_type" character varying(255) NOT NULL, "delivery_tat" character varying(255), CONSTRAINT "PK_5c595867ae59a54fc907c570700" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "store" ("id" SERIAL NOT NULL, "name" character varying(255) NOT NULL, "display_name" character varying(255) NOT NULL, "organization_code" character varying(255) NOT NULL, "logo" character varying(255), "gst_no" character varying(255) NOT NULL, "fssai_no" character varying(255) NOT NULL, "is_kyc_verified" boolean NOT NULL DEFAULT false, "participate_ondc" boolean NOT NULL DEFAULT false, "status" boolean NOT NULL DEFAULT false, "categoryId" integer, "store_address_id" integer, "store_bank_detail_id" integer, "store_kyc_document_id" integer, "store_timing_id" integer, "store_payment_method_id" integer, "store_config_id" integer, CONSTRAINT "REL_4b4118dbf5a272a2b06b4b9273" UNIQUE ("store_address_id"), CONSTRAINT "REL_e496b30a16beb8b8ea7d365200" UNIQUE ("store_bank_detail_id"), CONSTRAINT "REL_546f439a0766f0a8dd57168246" UNIQUE ("store_kyc_document_id"), CONSTRAINT "REL_529fc243cbc77a4e8b9d109046" UNIQUE ("store_timing_id"), CONSTRAINT "REL_2939f3b5f029f45bad173242ce" UNIQUE ("store_payment_method_id"), CONSTRAINT "REL_51d0174433fe899db4b05bb698" UNIQUE ("store_config_id"), CONSTRAINT "PK_f3172007d4de5ae8e7692759d79" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "store_payment_method" ("id" SERIAL NOT NULL, "cod" boolean NOT NULL DEFAULT true, "online" boolean NOT NULL DEFAULT true, CONSTRAINT "PK_141015572f3ba31f0a0f5ec830c" PRIMARY KEY ("id"))`);
        await queryRunner.query(`ALTER TABLE "store_available_day" ADD CONSTRAINT "FK_84819dd1f311614ec8c1b96f719" FOREIGN KEY ("storeId") REFERENCES "store"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "store_available_day" ADD CONSTRAINT "FK_cdeb4cc647091f9710f897edf9e" FOREIGN KEY ("dayId") REFERENCES "day"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "store_holiday" ADD CONSTRAINT "FK_7e4834847adec72090fa08609b8" FOREIGN KEY ("storeId") REFERENCES "store"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "store_online_payment_method" ADD CONSTRAINT "FK_43517ba43779e3d46121bbcb805" FOREIGN KEY ("storeId") REFERENCES "store"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "store_config_pincode" ADD CONSTRAINT "FK_c5ecdb41fa1bcba329d379958bf" FOREIGN KEY ("pincodesId") REFERENCES "store_config"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "store" ADD CONSTRAINT "FK_403171c8a649b0b9d55d8ccb77c" FOREIGN KEY ("categoryId") REFERENCES "category"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "store" ADD CONSTRAINT "FK_4b4118dbf5a272a2b06b4b92733" FOREIGN KEY ("store_address_id") REFERENCES "store_address"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "store" ADD CONSTRAINT "FK_e496b30a16beb8b8ea7d365200a" FOREIGN KEY ("store_bank_detail_id") REFERENCES "store_bank_detail"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "store" ADD CONSTRAINT "FK_546f439a0766f0a8dd571682467" FOREIGN KEY ("store_kyc_document_id") REFERENCES "store_kyc_document"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "store" ADD CONSTRAINT "FK_529fc243cbc77a4e8b9d1090465" FOREIGN KEY ("store_timing_id") REFERENCES "store_timing"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "store" ADD CONSTRAINT "FK_2939f3b5f029f45bad173242ce7" FOREIGN KEY ("store_payment_method_id") REFERENCES "store_payment_method"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "store" ADD CONSTRAINT "FK_51d0174433fe899db4b05bb698f" FOREIGN KEY ("store_config_id") REFERENCES "store_config"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "store" DROP CONSTRAINT "FK_51d0174433fe899db4b05bb698f"`);
        await queryRunner.query(`ALTER TABLE "store" DROP CONSTRAINT "FK_2939f3b5f029f45bad173242ce7"`);
        await queryRunner.query(`ALTER TABLE "store" DROP CONSTRAINT "FK_529fc243cbc77a4e8b9d1090465"`);
        await queryRunner.query(`ALTER TABLE "store" DROP CONSTRAINT "FK_546f439a0766f0a8dd571682467"`);
        await queryRunner.query(`ALTER TABLE "store" DROP CONSTRAINT "FK_e496b30a16beb8b8ea7d365200a"`);
        await queryRunner.query(`ALTER TABLE "store" DROP CONSTRAINT "FK_4b4118dbf5a272a2b06b4b92733"`);
        await queryRunner.query(`ALTER TABLE "store" DROP CONSTRAINT "FK_403171c8a649b0b9d55d8ccb77c"`);
        await queryRunner.query(`ALTER TABLE "store_config_pincode" DROP CONSTRAINT "FK_c5ecdb41fa1bcba329d379958bf"`);
        await queryRunner.query(`ALTER TABLE "store_online_payment_method" DROP CONSTRAINT "FK_43517ba43779e3d46121bbcb805"`);
        await queryRunner.query(`ALTER TABLE "store_holiday" DROP CONSTRAINT "FK_7e4834847adec72090fa08609b8"`);
        await queryRunner.query(`ALTER TABLE "store_available_day" DROP CONSTRAINT "FK_cdeb4cc647091f9710f897edf9e"`);
        await queryRunner.query(`ALTER TABLE "store_available_day" DROP CONSTRAINT "FK_84819dd1f311614ec8c1b96f719"`);
        await queryRunner.query(`DROP TABLE "store_payment_method"`);
        await queryRunner.query(`DROP TABLE "store"`);
        await queryRunner.query(`DROP TABLE "store_config"`);
        await queryRunner.query(`DROP TABLE "store_config_pincode"`);
        await queryRunner.query(`DROP TABLE "store_online_payment_method"`);
        await queryRunner.query(`DROP TABLE "store_holiday"`);
        await queryRunner.query(`DROP TABLE "store_timing"`);
        await queryRunner.query(`DROP TABLE "store_available_day"`);
        await queryRunner.query(`DROP TABLE "store_kyc_document"`);
        await queryRunner.query(`DROP TABLE "store_bank_detail"`);
        await queryRunner.query(`DROP TABLE "store_address"`);
    }

}
