-- لینک کوتاه ارسال گروهی با شمارش کلیک و درخواست. فقط افزودنی
CREATE TABLE IF NOT EXISTS "SmsLink" (
  "code" TEXT NOT NULL,
  "path" TEXT NOT NULL,
  "campaignId" TEXT,
  "clicks" INTEGER NOT NULL DEFAULT 0,
  "leads" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SmsLink_pkey" PRIMARY KEY ("code")
);
CREATE INDEX IF NOT EXISTS "SmsLink_campaignId_idx" ON "SmsLink"("campaignId");
