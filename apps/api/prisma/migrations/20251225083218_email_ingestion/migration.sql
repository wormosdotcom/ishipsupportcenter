-- AlterTable
ALTER TABLE "EmailMessage" ADD COLUMN     "attachments" JSONB,
ADD COLUMN     "subjectNormalized" TEXT;

-- AlterTable
ALTER TABLE "Ticket" ADD COLUMN     "subjectNormalized" TEXT;

-- CreateTable
CREATE TABLE "EmailIngestionState" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "mailbox" TEXT NOT NULL,
    "lastUid" INTEGER NOT NULL DEFAULT 0,
    "lastRunAt" TIMESTAMP(3),
    "lastError" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EmailIngestionState_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "EmailIngestionState_orgId_mailbox_key" ON "EmailIngestionState"("orgId", "mailbox");

-- AddForeignKey
ALTER TABLE "EmailIngestionState" ADD CONSTRAINT "EmailIngestionState_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Org"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
