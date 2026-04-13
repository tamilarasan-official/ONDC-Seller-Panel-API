import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Migration: SeedUserNotificationPreferencesDefaultTrue
 *
 * 1. Alters the column default of receive_order_notifications to TRUE so that
 *    any new rows created in the future default to opted-in.
 *
 * 2. Inserts a preference row (receive_order_notifications = true) for every
 *    user that does NOT already have one, so all existing users that never
 *    touched the preference toggle are treated as opted-in.
 *
 * 3. Updates any existing rows that were set to false by the old DEFAULT false
 *    auto-creation logic only if they were never explicitly set by the user.
 *    Because we cannot distinguish "user chose false" from "system defaulted
 *    to false", we opt for safety: only INSERT for missing rows, never UPDATE
 *    existing rows. Users who deliberately turned it off keep their choice.
 */
export class SeedUserNotificationPreferencesDefaultTrue1773200000000
  implements MigrationInterface
{
  name = 'SeedUserNotificationPreferencesDefaultTrue1773200000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // 1. Change column default to true for all future rows.
    await queryRunner.query(`
      ALTER TABLE "user_notification_preference"
      ALTER COLUMN "receive_order_notifications" SET DEFAULT true
    `);

    // 2. Insert preference rows for all users that have no row yet,
    //    defaulting receive_order_notifications to true.
    await queryRunner.query(`
      INSERT INTO "user_notification_preference" ("userId", "receive_order_notifications", "created_at", "updated_at")
      SELECT u.id, true, now(), now()
      FROM "user" u
      WHERE NOT EXISTS (
        SELECT 1
        FROM "user_notification_preference" pref
        WHERE pref."userId" = u.id
      )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Revert column default back to false.
    await queryRunner.query(`
      ALTER TABLE "user_notification_preference"
      ALTER COLUMN "receive_order_notifications" SET DEFAULT false
    `);

    // We cannot safely remove the rows inserted in up() without risking
    // deleting user-created rows, so down() only reverts the default.
  }
}
