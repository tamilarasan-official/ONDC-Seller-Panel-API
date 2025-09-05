import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateProductAdditionalInformationTable1754568760856
  implements MigrationInterface
{
  name = 'CreateProductAdditionalInformationTable1754568760856';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "public"."product_additional_information_food_type_enum" AS ENUM('veg', 'non-veg', 'egg')`,
    );
    await queryRunner.query(
      `CREATE TABLE "product_additional_information" ("id" SERIAL NOT NULL, "food_type" "public"."product_additional_information_food_type_enum" NOT NULL DEFAULT 'veg', "serving_info" character varying(255), "tags" jsonb, "spice_levels" jsonb, "frosting" jsonb, "nutritional_info" jsonb, CONSTRAINT "PK_a6e02b9423315ee052a2ec2c264" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `ALTER TABLE "product" ADD "product_additional_information_id" integer`,
    );
    await queryRunner.query(
      `ALTER TABLE "product" ADD CONSTRAINT "UQ_0d5e7f4ce3159279e64d93add25" UNIQUE ("product_additional_information_id")`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_category" ADD "storeId" integer`,
    );
    await queryRunner.query(
      `ALTER TABLE "product" ADD CONSTRAINT "FK_0d5e7f4ce3159279e64d93add25" FOREIGN KEY ("product_additional_information_id") REFERENCES "product_additional_information"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_category" ADD CONSTRAINT "FK_c9106ec76bedc2e5384fbb606ff" FOREIGN KEY ("storeId") REFERENCES "store"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_variant" ALTER COLUMN "barcode" DROP NOT NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "product_variant" ALTER COLUMN "barcode" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_category" DROP CONSTRAINT "FK_c9106ec76bedc2e5384fbb606ff"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product" DROP CONSTRAINT "FK_0d5e7f4ce3159279e64d93add25"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_category" DROP COLUMN "storeId"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product" DROP CONSTRAINT "UQ_0d5e7f4ce3159279e64d93add25"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product" DROP COLUMN "product_additional_information_id"`,
    );
    await queryRunner.query(`DROP TABLE "product_additional_information"`);
    await queryRunner.query(
      `DROP TYPE "public"."product_additional_information_food_type_enum"`,
    );
  }
}
