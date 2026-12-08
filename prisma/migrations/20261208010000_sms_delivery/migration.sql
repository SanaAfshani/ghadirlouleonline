-- وضعیت تحویل پیامک (GetDeliveries2 ملی پیامک). فقط افزودنی
ALTER TABLE "SmsLog" ADD COLUMN IF NOT EXISTS "delivery" INTEGER;
ALTER TABLE "SmsLog" ADD COLUMN IF NOT EXISTS "deliveryCheckedAt" TIMESTAMP(3);
ALTER TABLE "SmsCampaign" ADD COLUMN IF NOT EXISTS "recIds" TEXT NOT NULL DEFAULT '[]';
ALTER TABLE "SmsCampaign" ADD COLUMN IF NOT EXISTS "deliveries" TEXT NOT NULL DEFAULT '{}';
ALTER TABLE "SmsCampaign" ADD COLUMN IF NOT EXISTS "deliveryCheckedAt" TIMESTAMP(3);
