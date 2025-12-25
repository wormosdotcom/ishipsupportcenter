-- AlterTable
ALTER TABLE "AILog" DROP COLUMN "inputText",
DROP COLUMN "outputText",
ADD COLUMN     "inputJson" JSONB,
ADD COLUMN     "model" TEXT,
ADD COLUMN     "outputJson" JSONB;

-- AlterTable
ALTER TABLE "CustomerContact" ADD COLUMN     "whatsappNumber" TEXT;

-- AlterTable
ALTER TABLE "Ticket" ADD COLUMN     "closureSummaryCustomer" TEXT,
ADD COLUMN     "closureSummaryGeneratedAt" TIMESTAMP(3),
ADD COLUMN     "closureSummaryInternal" TEXT;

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

