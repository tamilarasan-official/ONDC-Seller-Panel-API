import { MigrationInterface, QueryRunner } from "typeorm";

export class CreateStoreMealTable1754565229905 implements MigrationInterface {
    name = 'CreateStoreMealTable1754565229905';

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TYPE "public"."store_config_meal_meal_type_enum" AS ENUM('Breakfast', 'Lunch', 'Snack', 'Dinner')`);
        await queryRunner.query(`CREATE TABLE "store_config_meal" ("id" SERIAL NOT NULL, "meal_type" "public"."store_config_meal_meal_type_enum" NOT NULL, "is_available" boolean NOT NULL DEFAULT false, "start_time" TIME, "end_time" TIME, "configId" integer, CONSTRAINT "PK_3ae3c2182d5fc80062dbcc189e8" PRIMARY KEY ("id"))`);
        await queryRunner.query(`ALTER TABLE "store_config_meal" ADD CONSTRAINT "FK_7da202ca87ff83388ced0326132" FOREIGN KEY ("configId") REFERENCES "store_config"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "store_config_meal" DROP CONSTRAINT "FK_7da202ca87ff83388ced0326132"`);
        await queryRunner.query(`DROP TABLE "store_config_meal"`);
        await queryRunner.query(`DROP TYPE "public"."store_config_meal_meal_type_enum"`);
    }
}
