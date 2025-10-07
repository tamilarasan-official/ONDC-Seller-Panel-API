import { MigrationInterface, QueryRunner } from "typeorm";

export class UpdateCustomerEntitiesForMultiApp1759820000000 implements MigrationInterface {
    name = 'UpdateCustomerEntitiesForMultiApp1759820000000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        // Remove unique constraint from customer email (allow duplicates)
        await queryRunner.query(`ALTER TABLE "customer" ALTER COLUMN "email" DROP NOT NULL`);
        
        // Add display_name field to customer
        await queryRunner.query(`ALTER TABLE "customer" ADD "display_name" character varying(255)`);
        
        // Remove OneToOne relationship between customer and billing address
        await queryRunner.query(`ALTER TABLE "customer" DROP CONSTRAINT IF EXISTS "FK_8abe81b9aac151ae60bf507ad15"`);
        await queryRunner.query(`ALTER TABLE "customer" DROP CONSTRAINT IF EXISTS "REL_8abe81b9aac151ae60bf507ad1"`);
        await queryRunner.query(`ALTER TABLE "customer" DROP COLUMN IF EXISTS "billing_address_id"`);
        
        // Add customer_id to billing address for ManyToOne relationship
        await queryRunner.query(`ALTER TABLE "customer_billing_address" ADD "customer_id" integer`);
        await queryRunner.query(`ALTER TABLE "customer_billing_address" ADD "is_primary" boolean NOT NULL DEFAULT false`);
        
        // Add is_primary to shipping address
        await queryRunner.query(`ALTER TABLE "customer_shipping_address" ADD "is_primary" boolean NOT NULL DEFAULT false`);
        
        // Make address2 and address3 mandatory in billing address
        await queryRunner.query(`UPDATE "customer_billing_address" SET "address2" = '' WHERE "address2" IS NULL`);
        await queryRunner.query(`UPDATE "customer_billing_address" SET "address3" = '' WHERE "address3" IS NULL`);
        await queryRunner.query(`ALTER TABLE "customer_billing_address" ALTER COLUMN "address2" SET NOT NULL`);
        await queryRunner.query(`ALTER TABLE "customer_billing_address" ALTER COLUMN "address3" SET NOT NULL`);
        
        // Make address2 and address3 mandatory in shipping address
        await queryRunner.query(`UPDATE "customer_shipping_address" SET "address2" = '' WHERE "address2" IS NULL`);
        await queryRunner.query(`UPDATE "customer_shipping_address" SET "address3" = '' WHERE "address3" IS NULL`);
        await queryRunner.query(`ALTER TABLE "customer_shipping_address" ALTER COLUMN "address2" SET NOT NULL`);
        await queryRunner.query(`ALTER TABLE "customer_shipping_address" ALTER COLUMN "address3" SET NOT NULL`);
        
        // Fix pincode data type in billing address (integer to varchar)
        await queryRunner.query(`ALTER TABLE "customer_billing_address" ALTER COLUMN "pincode" TYPE character varying(10) USING "pincode"::text`);
        
        // Fix pincode data type in shipping address (integer to varchar)
        await queryRunner.query(`ALTER TABLE "customer_shipping_address" ALTER COLUMN "pincode" TYPE character varying(10) USING "pincode"::text`);
        
        // Add foreign key constraint for customer_billing_address
        await queryRunner.query(`ALTER TABLE "customer_billing_address" ADD CONSTRAINT "FK_customer_billing_address_customer" FOREIGN KEY ("customer_id") REFERENCES "customer"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        // Remove foreign key constraint
        await queryRunner.query(`ALTER TABLE "customer_billing_address" DROP CONSTRAINT IF EXISTS "FK_customer_billing_address_customer"`);
        
        // Revert pincode data type in shipping address (varchar to integer)
        await queryRunner.query(`ALTER TABLE "customer_shipping_address" ALTER COLUMN "pincode" TYPE integer USING "pincode"::integer`);
        
        // Revert pincode data type in billing address (varchar to integer)
        await queryRunner.query(`ALTER TABLE "customer_billing_address" ALTER COLUMN "pincode" TYPE integer USING "pincode"::integer`);
        
        // Make address2 and address3 nullable in shipping address
        await queryRunner.query(`ALTER TABLE "customer_shipping_address" ALTER COLUMN "address3" DROP NOT NULL`);
        await queryRunner.query(`ALTER TABLE "customer_shipping_address" ALTER COLUMN "address2" DROP NOT NULL`);
        
        // Make address2 and address3 nullable in billing address
        await queryRunner.query(`ALTER TABLE "customer_billing_address" ALTER COLUMN "address3" DROP NOT NULL`);
        await queryRunner.query(`ALTER TABLE "customer_billing_address" ALTER COLUMN "address2" DROP NOT NULL`);
        
        // Remove is_primary from shipping address
        await queryRunner.query(`ALTER TABLE "customer_shipping_address" DROP COLUMN "is_primary"`);
        
        // Remove customer_id and is_primary from billing address
        await queryRunner.query(`ALTER TABLE "customer_billing_address" DROP COLUMN "is_primary"`);
        await queryRunner.query(`ALTER TABLE "customer_billing_address" DROP COLUMN "customer_id"`);
        
        // Restore OneToOne relationship between customer and billing address
        await queryRunner.query(`ALTER TABLE "customer" ADD "billing_address_id" integer`);
        await queryRunner.query(`ALTER TABLE "customer" ADD CONSTRAINT "REL_8abe81b9aac151ae60bf507ad1" UNIQUE ("billing_address_id")`);
        await queryRunner.query(`ALTER TABLE "customer" ADD CONSTRAINT "FK_8abe81b9aac151ae60bf507ad15" FOREIGN KEY ("billing_address_id") REFERENCES "customer_billing_address"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
        
        // Remove display_name field from customer
        await queryRunner.query(`ALTER TABLE "customer" DROP COLUMN "display_name"`);
        
        // Restore unique constraint on customer email
        await queryRunner.query(`ALTER TABLE "customer" ALTER COLUMN "email" SET NOT NULL`);
    }
}
