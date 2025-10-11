import { MigrationInterface, QueryRunner } from "typeorm";

export class AddEmailToOtpVerification1758609986740 implements MigrationInterface {
    name = 'AddEmailToOtpVerification1758609986740'

    public async up(queryRunner: QueryRunner): Promise<void> {
        // Check if email column already exists before adding it
        const hasEmailColumn = await queryRunner.hasColumn('otp_verifications', 'email');
        if (!hasEmailColumn) {
            await queryRunner.query(`ALTER TABLE "otp_verifications" ADD "email" character varying(255)`);
        }

        // Check if phone_number is already nullable before making it nullable
        const phoneNumberColumnInfo = await queryRunner.query(`
            SELECT is_nullable FROM information_schema.columns 
            WHERE table_name = 'otp_verifications' AND column_name = 'phone_number'
        `);
        if (phoneNumberColumnInfo.length > 0 && phoneNumberColumnInfo[0].is_nullable === 'NO') {
            await queryRunner.query(`ALTER TABLE "otp_verifications" ALTER COLUMN "phone_number" DROP NOT NULL`);
        }

        // Add check constraint if it doesn't exist
        const hasCheckConstraint = await queryRunner.query(`
            SELECT 1 FROM information_schema.table_constraints 
            WHERE constraint_name = 'CHK_OTP_PHONE_OR_EMAIL' 
            AND table_name = 'otp_verifications'
        `);
        if (hasCheckConstraint.length === 0) {
            await queryRunner.query(`ALTER TABLE "otp_verifications" ADD CONSTRAINT "CHK_OTP_PHONE_OR_EMAIL" CHECK (phone_number IS NOT NULL OR email IS NOT NULL)`);
        }

        // Create indexes only if they don't exist
        const hasPurposeIndex = await queryRunner.query(`
            SELECT 1 FROM pg_indexes 
            WHERE indexname = 'IDX_3f1497d19ea25fab0243fbb8a0'
        `);
        if (hasPurposeIndex.length === 0) {
            await queryRunner.query(`CREATE INDEX "IDX_3f1497d19ea25fab0243fbb8a0" ON "otp_verifications" ("purpose")`);
        }
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        // Drop check constraint if it exists
        const hasCheckConstraint = await queryRunner.query(`
            SELECT 1 FROM information_schema.table_constraints 
            WHERE constraint_name = 'CHK_OTP_PHONE_OR_EMAIL' 
            AND table_name = 'otp_verifications'
        `);
        if (hasCheckConstraint.length > 0) {
            await queryRunner.query(`ALTER TABLE "otp_verifications" DROP CONSTRAINT "CHK_OTP_PHONE_OR_EMAIL"`);
        }

        // Drop purpose index if it exists
        const hasPurposeIndex = await queryRunner.query(`
            SELECT 1 FROM pg_indexes 
            WHERE indexname = 'IDX_3f1497d19ea25fab0243fbb8a0'
        `);
        if (hasPurposeIndex.length > 0) {
            await queryRunner.query(`DROP INDEX "public"."IDX_3f1497d19ea25fab0243fbb8a0"`);
        }

        // Make phone_number NOT NULL again
        await queryRunner.query(`ALTER TABLE "otp_verifications" ALTER COLUMN "phone_number" SET NOT NULL`);

        // Drop email column if it exists
        const hasEmailColumn = await queryRunner.hasColumn('otp_verifications', 'email');
        if (hasEmailColumn) {
            await queryRunner.query(`ALTER TABLE "otp_verifications" DROP COLUMN "email"`);
        }
    }

}
