import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateUserNotificationPreferencesAndUserFcmToken1771100000000
  implements MigrationInterface
{
  name = 'CreateUserNotificationPreferencesAndUserFcmToken1771100000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const fcmTokenTableExists = await queryRunner.hasTable('user_fcm_token');
    if (!fcmTokenTableExists) {
      await queryRunner.query(`
        CREATE TABLE "user_fcm_token" (
          "id" SERIAL NOT NULL,
          "token" text NOT NULL,
          "device_type" character varying(20) NOT NULL DEFAULT 'web',
          "device_id" character varying(255),
          "browser" character varying(100),
          "is_active" boolean NOT NULL DEFAULT true,
          "last_active" TIMESTAMP,
          "created_at" TIMESTAMP NOT NULL DEFAULT now(),
          "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
          "userId" integer,
          CONSTRAINT "PK_user_fcm_token_id" PRIMARY KEY ("id")
        )
      `);
      console.log('✅ Created user_fcm_token table');
    } else {
      console.log('ℹ️  user_fcm_token table already exists');
    }

    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "IDX_user_fcm_token_user_token"
      ON "user_fcm_token" ("userId", "token")
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_user_fcm_token_user"
      ON "user_fcm_token" ("userId")
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_user_fcm_token_is_active"
      ON "user_fcm_token" ("is_active")
    `);

    const fcmTokenFkExists = await queryRunner.query(`
      SELECT con.conname
      FROM pg_constraint con
      JOIN pg_class rel ON rel.oid = con.conrelid
      WHERE rel.relname = 'user_fcm_token'
        AND con.conname = 'FK_user_fcm_token_user'
    `);

    if (fcmTokenFkExists.length === 0) {
      await queryRunner.query(`
        ALTER TABLE "user_fcm_token"
        ADD CONSTRAINT "FK_user_fcm_token_user"
        FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE NO ACTION
      `);
      console.log('✅ Added FK_user_fcm_token_user');
    } else {
      console.log('ℹ️  FK_user_fcm_token_user already exists');
    }

    const preferenceTableExists = await queryRunner.hasTable(
      'user_notification_preference',
    );
    if (!preferenceTableExists) {
      await queryRunner.query(`
        CREATE TABLE "user_notification_preference" (
          "id" SERIAL NOT NULL,
          "receive_order_notifications" boolean NOT NULL DEFAULT false,
          "created_at" TIMESTAMP NOT NULL DEFAULT now(),
          "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
          "userId" integer,
          CONSTRAINT "PK_user_notification_preference_id" PRIMARY KEY ("id")
        )
      `);
      console.log('✅ Created user_notification_preference table');
    } else {
      console.log('ℹ️  user_notification_preference table already exists');
    }

    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "IDX_user_notification_preference_user"
      ON "user_notification_preference" ("userId")
    `);

    const preferenceFkExists = await queryRunner.query(`
      SELECT con.conname
      FROM pg_constraint con
      JOIN pg_class rel ON rel.oid = con.conrelid
      WHERE rel.relname = 'user_notification_preference'
        AND con.conname = 'FK_user_notification_preference_user'
    `);

    if (preferenceFkExists.length === 0) {
      await queryRunner.query(`
        ALTER TABLE "user_notification_preference"
        ADD CONSTRAINT "FK_user_notification_preference_user"
        FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE NO ACTION
      `);
      console.log('✅ Added FK_user_notification_preference_user');
    } else {
      console.log('ℹ️  FK_user_notification_preference_user already exists');
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "user_notification_preference"
      DROP CONSTRAINT IF EXISTS "FK_user_notification_preference_user"
    `);
    await queryRunner.query(`DROP TABLE IF EXISTS "user_notification_preference"`);

    await queryRunner.query(`
      ALTER TABLE "user_fcm_token"
      DROP CONSTRAINT IF EXISTS "FK_user_fcm_token_user"
    `);
    await queryRunner.query(`DROP TABLE IF EXISTS "user_fcm_token"`);
  }
}
