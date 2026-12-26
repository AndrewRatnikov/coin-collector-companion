-- AlterTable
ALTER TABLE "Coin" ADD COLUMN     "collectorOnly" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "UserSet" ADD COLUMN     "circulationOnly" BOOLEAN NOT NULL DEFAULT false;
