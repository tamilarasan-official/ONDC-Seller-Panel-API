import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddFaviconAndWhatsappSupportToOrganization1773300000000
  implements MigrationInterface
{
  name = 'AddFaviconAndWhatsappSupportToOrganization1773300000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const columns = await queryRunner.query(`
      SELECT column_name
      FROM information_schema.columns
      WHERE table_name = 'organization'
        AND column_name IN ('favicon_url', 'whatsapp_support_number')
    `);
    const existingColumns = new Set(
      columns.map((row: { column_name: string }) => row.column_name),
    );

    if (!existingColumns.has('favicon_url')) {
      await queryRunner.query(`
        ALTER TABLE "organization"
        ADD COLUMN "favicon_url" text
      `);
      console.log('✅ Added organization.favicon_url');
    }

    if (!existingColumns.has('whatsapp_support_number')) {
      await queryRunner.query(`
        ALTER TABLE "organization"
        ADD COLUMN "whatsapp_support_number" character varying(255)
      `);
      console.log('✅ Added organization.whatsapp_support_number');
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "organization"
      DROP COLUMN IF EXISTS "whatsapp_support_number"
    `);
    await queryRunner.query(`
      ALTER TABLE "organization"
      DROP COLUMN IF EXISTS "favicon_url"
    `);
  }
}
