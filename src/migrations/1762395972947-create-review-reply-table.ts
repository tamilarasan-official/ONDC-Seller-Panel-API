import { MigrationInterface, QueryRunner } from "typeorm";

export class CreateReviewReplyTable1762395972947 implements MigrationInterface {
    name = 'CreateReviewReplyTable1762395972947'

    public async up(queryRunner: QueryRunner): Promise<void> {

        await queryRunner.query(`
        CREATE TYPE "public"."reviews_status_enum" AS ENUM ('visible', 'hidden', 'flagged')
    `);

        await queryRunner.query(`
        CREATE TABLE "reviews" (
            "id" SERIAL NOT NULL,
            "order_id" character varying(36),
            "store_id" integer,
            "food_quality" jsonb,
            "user_phone" character varying(20) NOT NULL,
            "rating" integer NOT NULL,
            "title" character varying(255),
            "comments" text,
            "status" "public"."reviews_status_enum" NOT NULL DEFAULT 'visible',
            "aspects" jsonb,
            "created_at" TIMESTAMP NOT NULL DEFAULT now(),
            "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
            CONSTRAINT "PK_231ae565c273ee700b283f15c1d" PRIMARY KEY ("id")
        )
    `);

        await queryRunner.query(`
        CREATE INDEX "IDX_d885bb794bc1921bc55388ce28" ON "reviews" ("user_phone")
    `);

        await queryRunner.query(`
        CREATE TYPE "public"."review_replies_review_type_enum" AS ENUM ('store', 'item')
    `);

        await queryRunner.query(`
        CREATE TABLE "review_replies" (
            "id" SERIAL NOT NULL,
            "review_type" "public"."review_replies_review_type_enum" NOT NULL,
            "review_id" integer NOT NULL,
            "reply_text" text NOT NULL,
            "reply_user_phone" character varying(20) NOT NULL,
            "created_at" TIMESTAMP NOT NULL DEFAULT now(),
            "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
            CONSTRAINT "PK_ba79cc5b487adc14fc3fe8b484d" PRIMARY KEY ("id")
        )
    `);

        await queryRunner.query(`
        CREATE INDEX "IDX_4b343f41daa49ce42b5b07d77e" ON "review_replies" ("review_id")
    `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {

        await queryRunner.query(`DROP INDEX "public"."IDX_4b343f41daa49ce42b5b07d77e"`);
        await queryRunner.query(`DROP TABLE "review_replies"`);
        await queryRunner.query(`DROP TYPE "public"."review_replies_review_type_enum"`);

        await queryRunner.query(`DROP INDEX "public"."IDX_d885bb794bc1921bc55388ce28"`);
        await queryRunner.query(`DROP TABLE "reviews"`);
        await queryRunner.query(`DROP TYPE "public"."reviews_status_enum"`);
    }
}
