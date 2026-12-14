-- AlterTable
ALTER TABLE "Ownership" ADD COLUMN     "currency" TEXT,
ADD COLUMN     "note" TEXT,
ADD COLUMN     "pricePaid" DECIMAL(12,2),
ADD COLUMN     "quantity" INTEGER NOT NULL DEFAULT 1;
