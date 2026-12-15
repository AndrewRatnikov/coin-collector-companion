-- CreateEnum
CREATE TYPE "DataReportCategory" AS ENUM ('photo', 'photo_licence', 'mintage', 'key_date', 'year', 'mint_mark', 'specs', 'duplicate', 'other');

-- CreateEnum
CREATE TYPE "DataReportStatus" AS ENUM ('open', 'fixed', 'wont_fix', 'duplicate');

-- CreateTable
CREATE TABLE "DataReport" (
    "id" TEXT NOT NULL,
    "coinId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "category" "DataReportCategory" NOT NULL,
    "suggestedValue" TEXT,
    "shownValue" TEXT,
    "sourceUrl" TEXT,
    "note" TEXT,
    "status" "DataReportStatus" NOT NULL DEFAULT 'open',
    "reply" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolvedAt" TIMESTAMP(3),
    "resolvedById" TEXT,

    CONSTRAINT "DataReport_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "DataReport_status_createdAt_idx" ON "DataReport"("status", "createdAt");

-- CreateIndex
CREATE INDEX "DataReport_coinId_idx" ON "DataReport"("coinId");

-- CreateIndex
CREATE INDEX "DataReport_userId_idx" ON "DataReport"("userId");

-- AddForeignKey
ALTER TABLE "DataReport" ADD CONSTRAINT "DataReport_coinId_fkey" FOREIGN KEY ("coinId") REFERENCES "Coin"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DataReport" ADD CONSTRAINT "DataReport_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DataReport" ADD CONSTRAINT "DataReport_resolvedById_fkey" FOREIGN KEY ("resolvedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- One open report per reporter, coin and category (R9). Partial, so it is not in schema.prisma.
CREATE UNIQUE INDEX "DataReport_open_unique" ON "DataReport"("userId", "coinId", "category") WHERE "status" = 'open';
