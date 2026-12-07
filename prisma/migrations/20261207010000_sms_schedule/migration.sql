-- پیامک زمان‌دار (ارسال گروهی در زمان تعیین‌شده). فقط افزودنی
ALTER TABLE "SmsCampaign" ADD COLUMN IF NOT EXISTS "scheduledAt" TIMESTAMP(3);
ALTER TABLE "SmsCampaign" ADD COLUMN IF NOT EXISTS "startedAt" TIMESTAMP(3);
CREATE INDEX IF NOT EXISTS "SmsCampaign_status_scheduledAt_idx" ON "SmsCampaign"("status", "scheduledAt");
