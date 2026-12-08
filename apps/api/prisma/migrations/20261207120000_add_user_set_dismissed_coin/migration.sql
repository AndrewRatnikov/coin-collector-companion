-- CreateTable
CREATE TABLE "UserSetDismissedCoin" (
    "userSetId" TEXT NOT NULL,
    "coinId" TEXT NOT NULL,
    "dismissedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UserSetDismissedCoin_pkey" PRIMARY KEY ("userSetId","coinId")
);

-- AddForeignKey
ALTER TABLE "UserSetDismissedCoin" ADD CONSTRAINT "UserSetDismissedCoin_userSetId_fkey" FOREIGN KEY ("userSetId") REFERENCES "UserSet"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserSetDismissedCoin" ADD CONSTRAINT "UserSetDismissedCoin_coinId_fkey" FOREIGN KEY ("coinId") REFERENCES "Coin"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

