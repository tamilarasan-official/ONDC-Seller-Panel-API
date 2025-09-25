import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateFCMNotificationTables1758620000000
  implements MigrationInterface
{
  name = 'CreateFCMNotificationTables1758620000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Create store_fcm_token table
    await queryRunner.query(`
      CREATE TABLE "store_fcm_token" (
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
        "storeId" integer, 
        CONSTRAINT "PK_store_fcm_token_id" PRIMARY KEY ("id")
      )
    `);

    // Create unique index for store_fcm_token
    await queryRunner.query(`
      CREATE UNIQUE INDEX "IDX_store_fcm_token_user_store_token" 
      ON "store_fcm_token" ("userId", "storeId", "token")
    `);

    // Create store_notification table
    await queryRunner.query(`
      CREATE TABLE "store_notification" (
        "id" SERIAL NOT NULL, 
        "title" character varying(255) NOT NULL, 
        "body" text NOT NULL, 
        "data" jsonb, 
        "type" character varying(50) NOT NULL, 
        "icon" character varying(255), 
        "click_action" character varying(255), 
        "sent_count" integer NOT NULL DEFAULT 0, 
        "is_sent" boolean NOT NULL DEFAULT false, 
        "sent_at" TIMESTAMP, 
        "created_at" TIMESTAMP NOT NULL DEFAULT now(), 
        "storeId" integer, 
        CONSTRAINT "PK_store_notification_id" PRIMARY KEY ("id")
      )
    `);

    // Create user_store_notification_status table
    await queryRunner.query(`
      CREATE TABLE "user_store_notification_status" (
        "id" SERIAL NOT NULL, 
        "is_read" boolean NOT NULL DEFAULT false, 
        "is_received" boolean NOT NULL DEFAULT false, 
        "created_at" TIMESTAMP NOT NULL DEFAULT now(), 
        "read_at" TIMESTAMP, 
        "userId" integer, 
        "notificationId" integer, 
        CONSTRAINT "PK_user_store_notification_status_id" PRIMARY KEY ("id")
      )
    `);

    // Create unique constraint for user_store_notification_status
    await queryRunner.query(`
      ALTER TABLE "user_store_notification_status" 
      ADD CONSTRAINT "UQ_user_store_notification_status_user_notification" 
      UNIQUE ("userId", "notificationId")
    `);

    // Add foreign key constraints for store_fcm_token
    await queryRunner.query(`
      ALTER TABLE "store_fcm_token" 
      ADD CONSTRAINT "FK_store_fcm_token_user" 
      FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE NO ACTION
    `);

    await queryRunner.query(`
      ALTER TABLE "store_fcm_token" 
      ADD CONSTRAINT "FK_store_fcm_token_store" 
      FOREIGN KEY ("storeId") REFERENCES "store"("id") ON DELETE CASCADE ON UPDATE NO ACTION
    `);

    // Add foreign key constraints for store_notification
    await queryRunner.query(`
      ALTER TABLE "store_notification" 
      ADD CONSTRAINT "FK_store_notification_store" 
      FOREIGN KEY ("storeId") REFERENCES "store"("id") ON DELETE CASCADE ON UPDATE NO ACTION
    `);

    // Add foreign key constraints for user_store_notification_status
    await queryRunner.query(`
      ALTER TABLE "user_store_notification_status" 
      ADD CONSTRAINT "FK_user_store_notification_status_user" 
      FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE NO ACTION
    `);

    await queryRunner.query(`
      ALTER TABLE "user_store_notification_status" 
      ADD CONSTRAINT "FK_user_store_notification_status_notification" 
      FOREIGN KEY ("notificationId") REFERENCES "store_notification"("id") ON DELETE CASCADE ON UPDATE NO ACTION
    `);

    // Create indexes for better performance
    await queryRunner.query(`
      CREATE INDEX "IDX_store_fcm_token_user_store" 
      ON "store_fcm_token" ("userId", "storeId")
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_store_fcm_token_is_active" 
      ON "store_fcm_token" ("is_active")
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_store_notification_store" 
      ON "store_notification" ("storeId")
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_store_notification_type" 
      ON "store_notification" ("type")
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_store_notification_created_at" 
      ON "store_notification" ("created_at")
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_user_store_notification_status_user" 
      ON "user_store_notification_status" ("userId")
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_user_store_notification_status_is_read" 
      ON "user_store_notification_status" ("is_read")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Drop foreign key constraints
    await queryRunner.query(`
      ALTER TABLE "user_store_notification_status" 
      DROP CONSTRAINT "FK_user_store_notification_status_notification"
    `);

    await queryRunner.query(`
      ALTER TABLE "user_store_notification_status" 
      DROP CONSTRAINT "FK_user_store_notification_status_user"
    `);

    await queryRunner.query(`
      ALTER TABLE "store_notification" 
      DROP CONSTRAINT "FK_store_notification_store"
    `);

    await queryRunner.query(`
      ALTER TABLE "store_fcm_token" 
      DROP CONSTRAINT "FK_store_fcm_token_store"
    `);

    await queryRunner.query(`
      ALTER TABLE "store_fcm_token" 
      DROP CONSTRAINT "FK_store_fcm_token_user"
    `);

    // Drop tables
    await queryRunner.query(`DROP TABLE "user_store_notification_status"`);
    await queryRunner.query(`DROP TABLE "store_notification"`);
    await queryRunner.query(`DROP TABLE "store_fcm_token"`);
  }
}
