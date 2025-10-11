import { MigrationInterface, QueryRunner } from "typeorm";

export class GenerateStoreConfigDeliveryConfigs1757086470286 implements MigrationInterface {
    name = 'GenerateStoreConfigDeliveryConfigs1757086470286'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TYPE "public"."store_config_zone_city_charge_mode_enum" AS ENUM('FREE', 'FIXED', 'API')`);
        await queryRunner.query(`ALTER TABLE "store_config_zone_city" ADD "charge_mode" "public"."store_config_zone_city_charge_mode_enum" NOT NULL DEFAULT 'FREE'`);
        await queryRunner.query(`ALTER TABLE "store_config_zone_city" ADD "fixed_charge" numeric(10,2) NOT NULL DEFAULT '0'`);
        await queryRunner.query(`ALTER TABLE "store_config" ADD "delivery_charge_type" integer NOT NULL DEFAULT '1'`);
        await queryRunner.query(`ALTER TABLE "store_config" ADD "delivery_charges_acquired_by" integer NOT NULL DEFAULT '1'`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "store_config" DROP COLUMN "delivery_charges_acquired_by"`);
        await queryRunner.query(`ALTER TABLE "store_config" DROP COLUMN "delivery_charge_type"`);
        await queryRunner.query(`ALTER TABLE "store_config_zone_city" DROP COLUMN "fixed_charge"`);
        await queryRunner.query(`ALTER TABLE "store_config_zone_city" DROP COLUMN "charge_mode"`);
        await queryRunner.query(`DROP TYPE "public"."store_config_zone_city_charge_mode_enum"`);
    }

}
