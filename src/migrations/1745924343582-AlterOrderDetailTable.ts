import { MigrationInterface, QueryRunner } from 'typeorm';

export class AlterOrderDetailTable1745924343582 implements MigrationInterface {
  name = 'AlterOrderDetailTable1745924343582';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "order_detail" DROP CONSTRAINT "FK_a3647bd11aed3cf968c9ce9b835"`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_detail" DROP CONSTRAINT "FK_88850b85b38a8a2ded17a1f5369"`,
    );
    await queryRunner.query(`ALTER TABLE "order_detail" DROP COLUMN "orderId"`);
    await queryRunner.query(
      `ALTER TABLE "order_detail" DROP COLUMN "productId"`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_detail" ADD "order_id" integer NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_detail" ADD "product_id" integer NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_detail" ADD CONSTRAINT "FK_a6ac5c99b8c02bd4ee53d3785be" FOREIGN KEY ("order_id") REFERENCES "order"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_detail" ADD CONSTRAINT "FK_985d5f728e1eebe4a3eabc43aac" FOREIGN KEY ("product_id") REFERENCES "product"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "order_detail" DROP CONSTRAINT "FK_985d5f728e1eebe4a3eabc43aac"`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_detail" DROP CONSTRAINT "FK_a6ac5c99b8c02bd4ee53d3785be"`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_detail" DROP COLUMN "product_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_detail" DROP COLUMN "order_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_detail" ADD "productId" integer NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_detail" ADD "orderId" integer NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_detail" ADD CONSTRAINT "FK_88850b85b38a8a2ded17a1f5369" FOREIGN KEY ("orderId") REFERENCES "order"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_detail" ADD CONSTRAINT "FK_a3647bd11aed3cf968c9ce9b835" FOREIGN KEY ("productId") REFERENCES "product"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }
}
