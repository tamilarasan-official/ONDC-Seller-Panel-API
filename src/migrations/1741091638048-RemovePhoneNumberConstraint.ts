import { MigrationInterface, QueryRunner } from 'typeorm';

export class RemovePhoneNumberConstraint1741091638048
  implements MigrationInterface
{
  name = 'RemovePhoneNumberConstraint1741091638048';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "store_address" DROP CONSTRAINT "UQ_8bcc0654d3315f98b2b953ca39a"`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "store_address" ADD CONSTRAINT "UQ_8bcc0654d3315f98b2b953ca39a" UNIQUE ("phone_number")`,
    );
  }
}
