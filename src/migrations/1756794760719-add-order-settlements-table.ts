import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddOrderSettlementsTable1756794760719
  implements MigrationInterface
{
  name = 'AddOrderSettlementsTable1756794760719';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "public"."order_settlement_settled_by_type_enum" AS ENUM('buyer', 'seller', 'logistics', 'store')`,
    );
    await queryRunner.query(
      `CREATE TABLE "order_settlement" ("id" SERIAL NOT NULL, "payment_type" character varying(255) NOT NULL, "settled_by_type" "public"."order_settlement_settled_by_type_enum" NOT NULL, "charges" numeric(10,2) NOT NULL, "settlement_status" character varying(255) NOT NULL, "settled_by" character varying(255) NOT NULL, "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "orderId" integer NOT NULL, CONSTRAINT "PK_e0067e243ab0a4b55b6b673bd85" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_settlement" ADD CONSTRAINT "FK_6568a39f4d77382280b02205433" FOREIGN KEY ("orderId") REFERENCES "order"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "order_settlement" DROP CONSTRAINT "FK_6568a39f4d77382280b02205433"`,
    );
    await queryRunner.query(`DROP TABLE "order_settlement"`);
    await queryRunner.query(
      `DROP TYPE "public"."order_settlement_settled_by_type_enum"`,
    );
  }
}
