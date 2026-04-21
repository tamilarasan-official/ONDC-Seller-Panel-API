import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Adds an index on `user.email` to speed up store creation owner lookup
 * (`SELECT * FROM "user" WHERE email = $1`). Without this index, the lookup
 * falls back to a sequential scan on a large users table, which can dominate
 * the request latency.
 *
 * IF NOT EXISTS is used to keep this idempotent and safe to run on
 * environments where someone may have created the index by hand. Plain
 * (non-CONCURRENTLY) creation is fine here because the users table is
 * small/medium and TypeORM migrations run inside a transaction by default —
 * if you have a very large users table in production and want zero-downtime,
 * change to `CREATE INDEX CONCURRENTLY` and run this migration outside a
 * transaction (TypeORM: implement `transaction = false`).
 */
export class AddIndexOnUserEmail1773200000000 implements MigrationInterface {
  name = 'AddIndexOnUserEmail1773200000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_user_email" ON "user" ("email")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_user_email"`);
  }
}
