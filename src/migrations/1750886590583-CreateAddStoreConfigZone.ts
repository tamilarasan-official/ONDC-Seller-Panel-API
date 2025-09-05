import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateAddStoreConfigZone1750886590583
  implements MigrationInterface
{
  name = 'CreateAddStoreConfigZone1750886590583';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "store_config_zone" ("id" SERIAL NOT NULL,"state" character varying(255) NOT NULL,"configId" integer,CONSTRAINT "PK_1e11b9321b770310af6056f49ef" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `ALTER TABLE "store_config_zone" ADD CONSTRAINT "FK_0b1e767ad62b1bb0c3199d33c73" FOREIGN KEY ("configId") REFERENCES "store_config"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `CREATE TABLE "store_config_zone_city" ("id" SERIAL NOT NULL, "name" character varying(255) NOT NULL,"pincodes" text array,"zoneId" integer, CONSTRAINT "PK_285ac1023a57bdfa0d0c05994f5" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `ALTER TABLE "store_config_zone_city" ADD CONSTRAINT "FK_9bbaf3ad491f737a38fd3970896" FOREIGN KEY ("zoneId") REFERENCES "store_config_zone"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "store_config_zone_city" DROP CONSTRAINT "FK_9bbaf3ad491f737a38fd3970896"`,
    );
    await queryRunner.query(`DROP TABLE "store_config_zone_city"`);
    await queryRunner.query(
      `ALTER TABLE "store_config_zone" DROP CONSTRAINT "FK_0b1e767ad62b1bb0c3199d33c73"`,
    );
    await queryRunner.query(`DROP TABLE "store_config_zone"`);
  }
}
