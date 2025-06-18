import { MigrationInterface, QueryRunner } from "typeorm";

export class AlterProductInventoryTable1750163867175 implements MigrationInterface {
    name = 'AlterProductInventoryTable1750163867175'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "product_inventory" ADD "combinationId" integer`);
        await queryRunner.query(`ALTER TABLE "product_inventory" ADD "customizationId" integer`);
        await queryRunner.query(`ALTER TABLE "product_inventory" ADD CONSTRAINT "FK_a7808140fe68b7b671370a5aca2" FOREIGN KEY ("combinationId") REFERENCES "product_variant_combination"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "product_inventory" ADD CONSTRAINT "FK_66171a7c959aff298e54ad3a386" FOREIGN KEY ("customizationId") REFERENCES "product_customization"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "product_inventory" DROP CONSTRAINT "FK_66171a7c959aff298e54ad3a386"`);
        await queryRunner.query(`ALTER TABLE "product_inventory" DROP CONSTRAINT "FK_a7808140fe68b7b671370a5aca2"`);
        await queryRunner.query(`ALTER TABLE "product_inventory" DROP COLUMN "customizationId"`);
        await queryRunner.query(`ALTER TABLE "product_inventory" DROP COLUMN "combinationId"`);
    }

}
