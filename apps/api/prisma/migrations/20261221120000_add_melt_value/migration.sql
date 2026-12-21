-- CreateEnum
CREATE TYPE "CoinMetal" AS ENUM ('silver', 'gold', 'none');

-- CreateEnum
CREATE TYPE "SpotMetal" AS ENUM ('silver', 'gold');

-- AlterTable
ALTER TABLE "Coin" ADD COLUMN     "metal" "CoinMetal" NOT NULL DEFAULT 'none',
ADD COLUMN     "pureMetalOzt" DOUBLE PRECISION,
ADD COLUMN     "purity" DOUBLE PRECISION;

-- CreateTable
CREATE TABLE "SpotPrice" (
    "id" TEXT NOT NULL,
    "metal" "SpotMetal" NOT NULL,
    "pricePerOztUsd" DECIMAL(12,4) NOT NULL,
    "fetchedAt" TIMESTAMP(3) NOT NULL,
    "source" TEXT NOT NULL,

    CONSTRAINT "SpotPrice_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SpotPrice_metal_fetchedAt_idx" ON "SpotPrice"("metal", "fetchedAt");
