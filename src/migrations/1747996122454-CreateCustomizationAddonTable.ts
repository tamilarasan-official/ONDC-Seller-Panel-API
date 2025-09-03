import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateCustomizationAddonTable1747996122454
  implements MigrationInterface
{
  name = 'CreateCustomizationAddonTable1747996122454';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "product_customization_addon" ("id" SERIAL NOT NULL, "product_customization_id" integer, "customization_category_id" integer, CONSTRAINT "PK_5287811efd8c30d7f6823b4f84e" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_customization" ADD "original_price" numeric(10,2) NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_customization" ADD "gst_price" numeric(10,2) NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_customization_addon" ADD CONSTRAINT "FK_cfc6b59980005e18548918bd218" FOREIGN KEY ("product_customization_id") REFERENCES "product_customization"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_customization_addon" ADD CONSTRAINT "FK_d998f11799db9db103a2ab4ba47" FOREIGN KEY ("customization_category_id") REFERENCES "customization_category"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "product_customization_addon" DROP CONSTRAINT "FK_d998f11799db9db103a2ab4ba47"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_customization_addon" DROP CONSTRAINT "FK_cfc6b59980005e18548918bd218"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_customization" DROP COLUMN "gst_price"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_customization" DROP COLUMN "original_price"`,
    );
    await queryRunner.query(`DROP TABLE "product_customization_addon"`);
  }
}
