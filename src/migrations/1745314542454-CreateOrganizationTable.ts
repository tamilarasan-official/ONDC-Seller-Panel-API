import { MigrationInterface, QueryRunner } from "typeorm";

export class CreateOrganizationTable1745314542454 implements MigrationInterface {
    name = 'CreateOrganizationTable1745314542454'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "organization" ("id" SERIAL NOT NULL, "organization_name" character varying(255) NOT NULL, "organization_code" character varying(255) NOT NULL, "logo" text NOT NULL, "short_description" text NOT NULL, "long_description" text NOT NULL, "address" text NOT NULL, "email" character varying(255) NOT NULL, "contact_number" character varying(255) NOT NULL, "website" character varying(255) NOT NULL, "gst_number" character varying(255) NOT NULL, "timezone" character varying(255) NOT NULL, "currency" character varying(255) NOT NULL, "date_format" character varying(255) NOT NULL, "account_number" character varying(255) NOT NULL, "bank_name" character varying(255) NOT NULL, "ifsc_code" character varying(255) NOT NULL, "branch_name" character varying(255) NOT NULL, "account_holder_name" character varying(255) NOT NULL, "pan_number" character varying(255) NOT NULL, "name_as_per_pan" character varying(255) NOT NULL, "date_of_incorporation" character varying(255) NOT NULL, "status" boolean NOT NULL DEFAULT true, CONSTRAINT "PK_472c1f99a32def1b0abb219cd67" PRIMARY KEY ("id"))`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP TABLE "organization"`);
    }

}
