-- CreateTable
CREATE TABLE "WhatsappSessionState" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "lastQr" TEXT,
    "statusAt" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP,
    "connectedAt" TIMESTAMP(3),
    "restartedAt" TIMESTAMP(3),
    "lastError" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WhatsappSessionState_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "WhatsappSessionState_orgId_key" ON "WhatsappSessionState"("orgId");

-- CreateIndex
CREATE UNIQUE INDEX "CustomerContact_orgId_whatsappNumber_key" ON "CustomerContact"("orgId", "whatsappNumber");

-- CreateIndex
CREATE INDEX "WhatsappMessage_orgId_fromNumber_timestamp_idx" ON "WhatsappMessage"("orgId", "fromNumber", "timestamp");

-- CreateIndex
CREATE INDEX "WhatsappMessage_orgId_chatId_idx" ON "WhatsappMessage"("orgId", "chatId");

-- CreateIndex
CREATE UNIQUE INDEX "WhatsappMessage_orgId_waMessageId_key" ON "WhatsappMessage"("orgId", "waMessageId");

-- AddForeignKey
ALTER TABLE "WhatsappSessionState" ADD CONSTRAINT "WhatsappSessionState_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Org"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
