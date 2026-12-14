-- CreateTable
CREATE TABLE "SmsVisit" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "device" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SmsVisit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SmsVisitEvent" (
    "id" TEXT NOT NULL,
    "visitId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "path" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SmsVisitEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SmsVisit_code_createdAt_idx" ON "SmsVisit"("code", "createdAt");

-- CreateIndex
CREATE INDEX "SmsVisit_createdAt_idx" ON "SmsVisit"("createdAt");

-- CreateIndex
CREATE INDEX "SmsVisitEvent_visitId_createdAt_idx" ON "SmsVisitEvent"("visitId", "createdAt");
