import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddUniqueConstraintStoreAddressTable1740393400496
  implements MigrationInterface
{
  name = 'AddUniqueConstraintStoreAddressTable1740393400496';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "store_address" ADD CONSTRAINT "UQ_8bcc0654d3315f98b2b953ca39a" UNIQUE ("phone_number")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "store_address" DROP CONSTRAINT "UQ_8bcc0654d3315f98b2b953ca39a"`,
    );
  }
}
