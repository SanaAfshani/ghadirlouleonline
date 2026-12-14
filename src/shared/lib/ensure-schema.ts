import { prisma } from '@/shared/lib/prisma';

/**
 * ستون‌هایی که کد جدید لازم دارد، اگر دیتابیس هنوز نداشته باشد (همان SQL مایگریشن‌های prisma/migrations، idempotent).
 * دیپلوی سرور اصلی (Runflare) فقط build می‌گیرد و migrate deploy اجرا نمی‌کند؛ بدون این، با دیپلوی کد جدید روی
 * دیتابیس قدیمی هر کوئری PriceItem/Quote خطای ۵۰۰ می‌داد. فقط ADD COLUMN / CREATE TABLE IF NOT EXISTS — هیچ داده‌ای تغییر/حذف نمی‌شود.
 * مایگریشن جدید که اضافه شد، دستورهایش را این‌جا هم بگذارید.
 */
const STATEMENTS = [
  // 20261017000000_price_item_specs
  `ALTER TABLE "PriceItem" ADD COLUMN IF NOT EXISTS "size" TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE "PriceItem" ADD COLUMN IF NOT EXISTS "grade" TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE "PriceItem" ADD COLUMN IF NOT EXISTS "spec" TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE "PriceItem" ADD COLUMN IF NOT EXISTS "dimensions" TEXT NOT NULL DEFAULT ''`,
  // 20261017120000_quote_order_tracking
  `ALTER TABLE "Quote" ADD COLUMN IF NOT EXISTS "orderStatus" TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE "Quote" ADD COLUMN IF NOT EXISTS "orderLog" TEXT NOT NULL DEFAULT '[]'`,
  `ALTER TABLE "Quote" ADD COLUMN IF NOT EXISTS "trackingNote" TEXT NOT NULL DEFAULT ''`,
  // 20261020000000_product_catalogs
  `ALTER TABLE "Product" ADD COLUMN IF NOT EXISTS "catalogs" TEXT NOT NULL DEFAULT '[]'`,
  // 20261024000000_project_seo
  `ALTER TABLE "Project" ADD COLUMN IF NOT EXISTS "metaTitle" TEXT`,
  `ALTER TABLE "Project" ADD COLUMN IF NOT EXISTS "metaDescription" TEXT`,
  `ALTER TABLE "Project" ADD COLUMN IF NOT EXISTS "focusKeyword" TEXT`,
  `ALTER TABLE "Project" ADD COLUMN IF NOT EXISTS "ogTitle" TEXT`,
  `ALTER TABLE "Project" ADD COLUMN IF NOT EXISTS "ogDescription" TEXT`,
  `ALTER TABLE "Project" ADD COLUMN IF NOT EXISTS "faqs" TEXT NOT NULL DEFAULT '[]'`,
  // 20261026000000_product_quote_only
  `ALTER TABLE "Product" ADD COLUMN IF NOT EXISTS "quoteOnly" BOOLEAN NOT NULL DEFAULT false`,
  // 20261105000000_blog_youtix_id
  `ALTER TABLE "BlogPost" ADD COLUMN IF NOT EXISTS "youtixId" TEXT`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "BlogPost_youtixId_key" ON "BlogPost"("youtixId")`,
  // 20261106000000_product_supply_status
  `ALTER TABLE "Product" ADD COLUMN IF NOT EXISTS "supplyStatus" TEXT NOT NULL DEFAULT ''`,
  // 20261106010000_category_content
  `ALTER TABLE "Category" ADD COLUMN IF NOT EXISTS "content" TEXT`,
  // 20261114000000_i18n_content
  `CREATE TABLE IF NOT EXISTS "ContentBlock" ("key" TEXT NOT NULL, "data" TEXT NOT NULL DEFAULT '{}', "updatedAt" TIMESTAMP(3) NOT NULL, CONSTRAINT "ContentBlock_pkey" PRIMARY KEY ("key"))`,
  `ALTER TABLE "Category" ADD COLUMN IF NOT EXISTS "translations" TEXT NOT NULL DEFAULT '{}'`,
  `ALTER TABLE "Product" ADD COLUMN IF NOT EXISTS "translations" TEXT NOT NULL DEFAULT '{}'`,
  `ALTER TABLE "BlogPost" ADD COLUMN IF NOT EXISTS "translations" TEXT NOT NULL DEFAULT '{}'`,
  `ALTER TABLE "Project" ADD COLUMN IF NOT EXISTS "translations" TEXT NOT NULL DEFAULT '{}'`,
  `ALTER TABLE "FAQ" ADD COLUMN IF NOT EXISTS "translations" TEXT NOT NULL DEFAULT '{}'`,
  `ALTER TABLE "Testimonial" ADD COLUMN IF NOT EXISTS "translations" TEXT NOT NULL DEFAULT '{}'`,
  `ALTER TABLE "PriceItem" ADD COLUMN IF NOT EXISTS "translations" TEXT NOT NULL DEFAULT '{}'`,
  // 20261207000000_sms
  `CREATE TABLE IF NOT EXISTS "SmsLog" ("id" TEXT NOT NULL, "kind" TEXT NOT NULL, "to" TEXT NOT NULL, "ok" BOOLEAN NOT NULL, "ref" TEXT NOT NULL DEFAULT '', "detail" TEXT NOT NULL DEFAULT '', "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "SmsLog_pkey" PRIMARY KEY ("id"))`,
  `CREATE INDEX IF NOT EXISTS "SmsLog_createdAt_idx" ON "SmsLog"("createdAt")`,
  `CREATE INDEX IF NOT EXISTS "SmsLog_kind_createdAt_idx" ON "SmsLog"("kind", "createdAt")`,
  `CREATE TABLE IF NOT EXISTS "SmsCampaign" ("id" TEXT NOT NULL, "text" TEXT NOT NULL, "recipients" TEXT NOT NULL DEFAULT '[]', "total" INTEGER NOT NULL, "sent" INTEGER NOT NULL DEFAULT 0, "failed" INTEGER NOT NULL DEFAULT 0, "status" TEXT NOT NULL DEFAULT 'SENDING', "error" TEXT NOT NULL DEFAULT '', "createdBy" TEXT NOT NULL DEFAULT '', "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "finishedAt" TIMESTAMP(3), CONSTRAINT "SmsCampaign_pkey" PRIMARY KEY ("id"))`,
  `CREATE INDEX IF NOT EXISTS "SmsCampaign_createdAt_idx" ON "SmsCampaign"("createdAt")`,
  // 20261207010000_sms_schedule
  `ALTER TABLE "SmsCampaign" ADD COLUMN IF NOT EXISTS "scheduledAt" TIMESTAMP(3)`,
  `ALTER TABLE "SmsCampaign" ADD COLUMN IF NOT EXISTS "startedAt" TIMESTAMP(3)`,
  `CREATE INDEX IF NOT EXISTS "SmsCampaign_status_scheduledAt_idx" ON "SmsCampaign"("status", "scheduledAt")`,
  // 20261208000000_sms_links
  `CREATE TABLE IF NOT EXISTS "SmsLink" ("code" TEXT NOT NULL, "path" TEXT NOT NULL, "campaignId" TEXT, "clicks" INTEGER NOT NULL DEFAULT 0, "leads" INTEGER NOT NULL DEFAULT 0, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "SmsLink_pkey" PRIMARY KEY ("code"))`,
  `CREATE INDEX IF NOT EXISTS "SmsLink_campaignId_idx" ON "SmsLink"("campaignId")`,
  // 20261208010000_sms_delivery
  `ALTER TABLE "SmsLog" ADD COLUMN IF NOT EXISTS "delivery" INTEGER`,
  `ALTER TABLE "SmsLog" ADD COLUMN IF NOT EXISTS "deliveryCheckedAt" TIMESTAMP(3)`,
  `ALTER TABLE "SmsCampaign" ADD COLUMN IF NOT EXISTS "recIds" TEXT NOT NULL DEFAULT '[]'`,
  `ALTER TABLE "SmsCampaign" ADD COLUMN IF NOT EXISTS "deliveries" TEXT NOT NULL DEFAULT '{}'`,
  `ALTER TABLE "SmsCampaign" ADD COLUMN IF NOT EXISTS "deliveryCheckedAt" TIMESTAMP(3)`,
  // 20261208020000_sms_bulk
  `ALTER TABLE "SmsCampaign" ADD COLUMN IF NOT EXISTS "bulkId" INTEGER`,
  `ALTER TABLE "SmsCampaign" ADD COLUMN IF NOT EXISTS "bulkStatus" INTEGER`,
  `ALTER TABLE "SmsCampaign" ADD COLUMN IF NOT EXISTS "target" TEXT NOT NULL DEFAULT ''`,
  // 20261214000000_sms_journeys
  `CREATE TABLE IF NOT EXISTS "SmsVisit" ("id" TEXT NOT NULL, "code" TEXT NOT NULL, "status" TEXT NOT NULL, "device" TEXT NOT NULL DEFAULT '', "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "SmsVisit_pkey" PRIMARY KEY ("id"))`,
  `CREATE TABLE IF NOT EXISTS "SmsVisitEvent" ("id" TEXT NOT NULL, "visitId" TEXT NOT NULL, "type" TEXT NOT NULL, "path" TEXT NOT NULL DEFAULT '', "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "SmsVisitEvent_pkey" PRIMARY KEY ("id"))`,
  `CREATE INDEX IF NOT EXISTS "SmsVisit_code_createdAt_idx" ON "SmsVisit"("code", "createdAt")`,
  `CREATE INDEX IF NOT EXISTS "SmsVisit_createdAt_idx" ON "SmsVisit"("createdAt")`,
  `CREATE INDEX IF NOT EXISTS "SmsVisitEvent_visitId_createdAt_idx" ON "SmsVisitEvent"("visitId", "createdAt")`,
];

export async function ensureSchema() {
  for (const sql of STATEMENTS) await prisma.$executeRawUnsafe(sql);
}
