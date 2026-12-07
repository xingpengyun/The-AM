-- AlterTable
ALTER TABLE "stores" ADD COLUMN     "biz_circle_type" VARCHAR(64),
ADD COLUMN     "biz_manager" VARCHAR(64),
ADD COLUMN     "extra_json" JSONB,
ADD COLUMN     "pinned_at" TIMESTAMP(3),
ADD COLUMN     "regional_manager" VARCHAR(64) NOT NULL DEFAULT '',
ADD COLUMN     "remark" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "rent" VARCHAR(64),
ADD COLUMN     "source_case_id" VARCHAR(64);
