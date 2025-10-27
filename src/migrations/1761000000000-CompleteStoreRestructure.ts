import { MigrationInterface, QueryRunner } from "typeorm";

export class CompleteStoreRestructure1761000000000 implements MigrationInterface {
    name = 'CompleteStoreRestructure1761000000000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        // Step 1: Add owner columns to store table if they don't exist
        await queryRunner.query(`
            ALTER TABLE store 
            ADD COLUMN IF NOT EXISTS owner_name VARCHAR(255) DEFAULT NULL,
            ADD COLUMN IF NOT EXISTS owner_phone_number VARCHAR(20) DEFAULT NULL,
            ADD COLUMN IF NOT EXISTS owner_email VARCHAR(255) DEFAULT NULL
        `);

        // Step 2: Move owner data from store_address to store table
        await queryRunner.query(`
            UPDATE store 
            SET 
                owner_name = sa.owner_name,
                owner_phone_number = sa.owner_phone_number,
                owner_email = sa.owner_email
            FROM store_address sa 
            WHERE store.store_address_id = sa.id 
            AND (sa.owner_name IS NOT NULL OR sa.owner_phone_number IS NOT NULL OR sa.owner_email IS NOT NULL)
        `);

        // Step 3: Update location_type to enum (clean up any invalid data first)
        await queryRunner.query(`
            UPDATE store 
            SET location_type = 'single' 
            WHERE location_type IS NULL OR location_type NOT IN ('single', 'multi')
        `);

        // Drop and recreate location_type as enum
        await queryRunner.query(`
            ALTER TABLE store 
            DROP COLUMN IF EXISTS location_type
        `);

        await queryRunner.query(`
            ALTER TABLE store 
            ADD COLUMN location_type VARCHAR(10) DEFAULT 'single' CHECK (location_type IN ('single', 'multi'))
        `);

        // Step 4: Add new multi-store fields and food_type to store table if they don't exist
        await queryRunner.query(`
            ALTER TABLE store 
            ADD COLUMN IF NOT EXISTS parent_store_id INTEGER,
            ADD COLUMN IF NOT EXISTS store_role VARCHAR(10) DEFAULT 'main' CHECK (store_role IN ('main', 'branch')),
            ADD COLUMN IF NOT EXISTS food_type VARCHAR(50) DEFAULT NULL
        `);

        // Step 5: Add foreign key constraint for parent_store_id
        await queryRunner.query(`
            ALTER TABLE store 
            ADD CONSTRAINT FK_store_parent_store 
            FOREIGN KEY (parent_store_id) REFERENCES store(id) ON DELETE SET NULL
        `);

        // Step 6: Remove owner fields from store_address table
        await queryRunner.query(`
            ALTER TABLE store_address 
            DROP COLUMN IF EXISTS owner_name,
            DROP COLUMN IF EXISTS owner_phone_number,
            DROP COLUMN IF EXISTS owner_email
        `);

        // Step 7: Add indexes for better performance
        await queryRunner.query(`
            CREATE INDEX IF NOT EXISTS IDX_store_parent_store_id ON store(parent_store_id)
        `);

        await queryRunner.query(`
            CREATE INDEX IF NOT EXISTS IDX_store_store_role ON store(store_role)
        `);

        await queryRunner.query(`
            CREATE INDEX IF NOT EXISTS IDX_store_food_type ON store(food_type)
        `);

        await queryRunner.query(`
            CREATE INDEX IF NOT EXISTS IDX_store_location_type ON store(location_type)
        `);

        // Step 8: Update bank detail relationship constraint
        // Remove the existing unique constraint on store_bank_detail_id if it exists
        await queryRunner.query(`
            ALTER TABLE store 
            DROP CONSTRAINT IF EXISTS UQ_store_bank_detail_id
        `);

        // Add index for better performance on bank detail lookups
        await queryRunner.query(`
            CREATE INDEX IF NOT EXISTS IDX_store_bank_detail_id ON store(store_bank_detail_id)
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        // Step 1: Add back owner fields to store_address table
        await queryRunner.query(`
            ALTER TABLE store_address 
            ADD COLUMN owner_name VARCHAR(255) DEFAULT NULL,
            ADD COLUMN owner_phone_number VARCHAR(20) DEFAULT NULL,
            ADD COLUMN owner_email VARCHAR(255) DEFAULT NULL
        `);

        // Step 2: Move owner data back from store to store_address
        await queryRunner.query(`
            UPDATE store_address 
            SET 
                owner_name = store.owner_name,
                owner_phone_number = store.owner_phone_number,
                owner_email = store.owner_email
            FROM store 
            WHERE store.store_address_id = store_address.id
        `);

        // Step 3: Remove foreign key constraint
        await queryRunner.query(`
            ALTER TABLE store 
            DROP CONSTRAINT IF EXISTS FK_store_parent_store
        `);

        // Step 4: Remove multi-store fields and food_type from store table
        await queryRunner.query(`
            ALTER TABLE store 
            DROP COLUMN IF EXISTS parent_store_id,
            DROP COLUMN IF EXISTS store_role,
            DROP COLUMN IF EXISTS food_type
        `);

        // Step 5: Revert location_type back to varchar
        await queryRunner.query(`
            ALTER TABLE store 
            DROP COLUMN IF EXISTS location_type
        `);

        await queryRunner.query(`
            ALTER TABLE store 
            ADD COLUMN location_type VARCHAR(255)
        `);

        // Step 6: Remove owner columns from store table
        await queryRunner.query(`
            ALTER TABLE store 
            DROP COLUMN IF EXISTS owner_name,
            DROP COLUMN IF EXISTS owner_phone_number,
            DROP COLUMN IF EXISTS owner_email
        `);

        // Step 7: Drop indexes
        await queryRunner.query(`
            DROP INDEX IF EXISTS IDX_store_parent_store_id
        `);

        await queryRunner.query(`
            DROP INDEX IF EXISTS IDX_store_store_role
        `);

        await queryRunner.query(`
            DROP INDEX IF EXISTS IDX_store_food_type
        `);

        await queryRunner.query(`
            DROP INDEX IF EXISTS IDX_store_location_type
        `);

        // Step 8: Revert bank detail relationship constraint
        // Drop the index we added
        await queryRunner.query(`
            DROP INDEX IF EXISTS IDX_store_bank_detail_id
        `);

        // Add back the unique constraint for OneToOne relationship
        await queryRunner.query(`
            ALTER TABLE store 
            ADD CONSTRAINT UQ_store_bank_detail_id UNIQUE (store_bank_detail_id)
        `);
    }
}
