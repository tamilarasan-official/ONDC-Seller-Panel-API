import { MigrationInterface, QueryRunner } from 'typeorm';

export class AlterOrderItemTableAddVariantAndFid1752064656295
  implements MigrationInterface
{
  name = 'AlterOrderItemTableAddVariantAndFid1752064656295';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "order_item" ADD "fid" character varying(255)`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_item" ADD "product_variant_id" integer`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_item" ADD CONSTRAINT "FK_19fe8036263238b4fb3866243bf" FOREIGN KEY ("product_variant_id") REFERENCES "product_variant"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_item" ADD "product_addon_id" integer`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_item" ADD CONSTRAINT "FK_15f03a437ff7599fc4638072f77" FOREIGN KEY ("product_addon_id") REFERENCES "product_addon"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "order_item" DROP CONSTRAINT "FK_15f03a437ff7599fc4638072f77"`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_item" DROP COLUMN "product_addon_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_item" DROP CONSTRAINT "FK_19fe8036263238b4fb3866243bf"`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_item" DROP COLUMN "product_variant_id"`,
    );
    await queryRunner.query(`ALTER TABLE "order_item" DROP COLUMN "fid"`);
  }
}
