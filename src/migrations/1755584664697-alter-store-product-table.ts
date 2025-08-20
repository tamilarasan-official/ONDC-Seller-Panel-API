import { MigrationInterface, QueryRunner } from "typeorm";

export class AlterStoreProductTable1755584664697 implements MigrationInterface {
    name = 'AlterStoreProductTable1755584664697'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
        UPDATE "store" SET "created_by" = NULL
        WHERE "created_by" IS NOT NULL
        AND "created_by" NOT IN (SELECT id FROM "user")
    `);
        await queryRunner.query(`
        UPDATE "store" SET "updated_by" = NULL
        WHERE "updated_by" IS NOT NULL
        AND "updated_by" NOT IN (SELECT id FROM "user")
    `);
        await queryRunner.query(`
        UPDATE "product" SET "created_by" = NULL
        WHERE "created_by" IS NOT NULL
        AND "created_by" NOT IN (SELECT id FROM "user")
    `);
        await queryRunner.query(`
        UPDATE "product" SET "updated_by" = NULL
        WHERE "updated_by" IS NOT NULL
        AND "updated_by" NOT IN (SELECT id FROM "user")
    `);

        await queryRunner.query(`ALTER TABLE "product" ADD CONSTRAINT "FK_b5effca691499d21c5ec683ced6" FOREIGN KEY ("created_by") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "product" ADD CONSTRAINT "FK_f2d871fad6c5e683b6111948f3d" FOREIGN KEY ("updated_by") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "store" ADD CONSTRAINT "FK_9fa565c4582dcf28700eacb607f" FOREIGN KEY ("created_by") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "store" ADD CONSTRAINT "FK_9f60798ca252592451b1e1db613" FOREIGN KEY ("updated_by") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "store" DROP CONSTRAINT "FK_9f60798ca252592451b1e1db613"`);
        await queryRunner.query(`ALTER TABLE "store" DROP CONSTRAINT "FK_9fa565c4582dcf28700eacb607f"`);
        await queryRunner.query(`ALTER TABLE "product" DROP CONSTRAINT "FK_f2d871fad6c5e683b6111948f3d"`);
        await queryRunner.query(`ALTER TABLE "product" DROP CONSTRAINT "FK_b5effca691499d21c5ec683ced6"`);
    }

}
