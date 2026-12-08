-- ارسال تصادفی از بانک شماره ملی پیامک (AddBulk). فقط افزودنی
ALTER TABLE "SmsCampaign" ADD COLUMN IF NOT EXISTS "bulkId" INTEGER;
ALTER TABLE "SmsCampaign" ADD COLUMN IF NOT EXISTS "bulkStatus" INTEGER;
ALTER TABLE "SmsCampaign" ADD COLUMN IF NOT EXISTS "target" TEXT NOT NULL DEFAULT '';
