-- AlterTable
ALTER TABLE "Application" ADD COLUMN "sentFrom" TEXT;

-- CreateTable
CREATE TABLE "EmailQueueJob" (
    "id" TEXT NOT NULL,
    "applicationId" TEXT NOT NULL,
    "toEmail" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "htmlBody" TEXT NOT NULL,
    "resumeId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "accountUser" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "lastError" TEXT,
    "sentAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EmailQueueJob_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "EmailQueueJob_applicationId_key" ON "EmailQueueJob"("applicationId");

-- CreateIndex
CREATE INDEX "EmailQueueJob_status_createdAt_idx" ON "EmailQueueJob"("status", "createdAt");

-- CreateIndex
CREATE INDEX "EmailQueueJob_accountUser_sentAt_idx" ON "EmailQueueJob"("accountUser", "sentAt");

-- AddForeignKey
ALTER TABLE "EmailQueueJob" ADD CONSTRAINT "EmailQueueJob_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "Application"("id") ON DELETE CASCADE ON UPDATE CASCADE;
