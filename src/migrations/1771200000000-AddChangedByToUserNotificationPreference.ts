import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddChangedByToUserNotificationPreference1771200000000
  implements MigrationInterface
{
  name = 'AddChangedByToUserNotificationPreference1771200000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "user_notification_preference"
      ALTER COLUMN "receive_order_notifications" SET DEFAULT false
    `);

    await queryRunner.query(`
      ALTER TABLE "user_notification_preference"
      ADD COLUMN IF NOT EXISTS "changed_by" integer NULL
    `);

    const changedByFkExists = await queryRunner.query(`
      SELECT con.conname
      FROM pg_constraint con
      JOIN pg_class rel ON rel.oid = con.conrelid
      WHERE rel.relname = 'user_notification_preference'
        AND con.conname = 'FK_user_notification_preference_changed_by'
    `);

    if (changedByFkExists.length === 0) {
      await queryRunner.query(`
        ALTER TABLE "user_notification_preference"
        ADD CONSTRAINT "FK_user_notification_preference_changed_by"
        FOREIGN KEY ("changed_by") REFERENCES "user"("id")
        ON DELETE SET NULL ON UPDATE NO ACTION
      `);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "user_notification_preference"
      ALTER COLUMN "receive_order_notifications" DROP DEFAULT
    `);

    await queryRunner.query(`
      ALTER TABLE "user_notification_preference"
      DROP CONSTRAINT IF EXISTS "FK_user_notification_preference_changed_by"
    `);

    await queryRunner.query(`
      ALTER TABLE "user_notification_preference"
      DROP COLUMN IF EXISTS "changed_by"
    `);
  }
}
