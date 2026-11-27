-- AlterTable
ALTER TABLE "Application" ADD COLUMN "openTrackToken" TEXT;
ALTER TABLE "Application" ADD COLUMN "openedAt" TIMESTAMP(3);
ALTER TABLE "Application" ADD COLUMN "lastOpenedAt" TIMESTAMP(3);
ALTER TABLE "Application" ADD COLUMN "openCount" INTEGER NOT NULL DEFAULT 0;

-- CreateIndex
CREATE UNIQUE INDEX "Application_openTrackToken_key" ON "Application"("openTrackToken");
