-- AlterTable
ALTER TABLE "CustomerContact" ADD COLUMN     "whatsappNumber" TEXT;

-- AlterTable
ALTER TABLE "WhatsappMessage" DROP COLUMN "deliveredAt",
DROP COLUMN "providerId",
ADD COLUMN     "chatId" TEXT NOT NULL,
ADD COLUMN     "mediaType" TEXT,
ADD COLUMN     "mediaUrl" TEXT,
ADD COLUMN     "rawJson" JSONB,
ADD COLUMN     "timestamp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "waMessageId" TEXT NOT NULL,
ALTER COLUMN "toNumber" DROP NOT NULL,
ALTER COLUMN "bodyText" DROP NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "CustomerContact_orgId_whatsappNumber_key" ON "CustomerContact"("orgId", "whatsappNumber");

-- CreateIndex
CREATE INDEX "WhatsappMessage_orgId_fromNumber_timestamp_idx" ON "WhatsappMessage"("orgId", "fromNumber", "timestamp");

-- CreateIndex
CREATE INDEX "WhatsappMessage_orgId_chatId_idx" ON "WhatsappMessage"("orgId", "chatId");

-- CreateIndex
CREATE UNIQUE INDEX "WhatsappMessage_orgId_waMessageId_key" ON "WhatsappMessage"("orgId", "waMessageId");

