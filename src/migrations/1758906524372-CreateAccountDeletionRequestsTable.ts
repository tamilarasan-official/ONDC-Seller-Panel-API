import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateAccountDeletionRequestsTable1758906524372 implements MigrationInterface {
  name = 'CreateAccountDeletionRequestsTable1758906524372';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Create account_deletion_requests table
    await queryRunner.query(`
      CREATE TABLE "account_deletion_requests" (
        "id" SERIAL NOT NULL,
        "user_id" integer NOT NULL,
        "reason" character varying(500),
        "status" character varying(20) NOT NULL DEFAULT 'pending',
        "source" character varying(20) NOT NULL DEFAULT 'web',
        "ip_address" character varying(45),
        "user_agent" text,
        "reviewed_by" integer,
        "admin_notes" text,
        "reviewed_at" TIMESTAMP,
        "completed_at" TIMESTAMP,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_account_deletion_requests" PRIMARY KEY ("id")
      )
    `);

    // Create indexes for performance
    await queryRunner.query(`
      CREATE INDEX "IDX_deletion_requests_user_id" ON "account_deletion_requests" ("user_id")
    `);
    
    await queryRunner.query(`
      CREATE INDEX "IDX_deletion_requests_status" ON "account_deletion_requests" ("status")
    `);
    
    await queryRunner.query(`
      CREATE INDEX "IDX_deletion_requests_created_at" ON "account_deletion_requests" ("created_at")
    `);

    // Add foreign key constraints
    await queryRunner.query(`
      ALTER TABLE "account_deletion_requests" 
      ADD CONSTRAINT "FK_deletion_requests_user" 
      FOREIGN KEY ("user_id") 
      REFERENCES "user"("id") 
      ON DELETE CASCADE
    `);

    await queryRunner.query(`
      ALTER TABLE "account_deletion_requests" 
      ADD CONSTRAINT "FK_deletion_requests_reviewed_by" 
      FOREIGN KEY ("reviewed_by") 
      REFERENCES "user"("id") 
      ON DELETE SET NULL
    `);

    // Add check constraints for enum values
    await queryRunner.query(`
      ALTER TABLE "account_deletion_requests" 
      ADD CONSTRAINT "CHK_deletion_request_status" 
      CHECK ("status" IN ('pending', 'approved', 'rejected', 'completed'))
    `);

    await queryRunner.query(`
      ALTER TABLE "account_deletion_requests" 
      ADD CONSTRAINT "CHK_deletion_request_source" 
      CHECK ("source" IN ('web', 'mobile_app', 'admin'))
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "account_deletion_requests"`);
  }
}
