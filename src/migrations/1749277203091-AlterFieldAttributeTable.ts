import { MigrationInterface, QueryRunner } from 'typeorm';

export class AlterFieldAttributeTable1749277203091
  implements MigrationInterface
{
  name = 'AlterFieldAttributeTable1749277203091';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "field_attribute" ADD "order" integer`,
    );
    await queryRunner.query(
      `ALTER TABLE "field_attribute" ADD "parent_id" integer`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "field_attribute" DROP COLUMN "parent_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "field_attribute" DROP COLUMN "order"`,
    );
  }
}
