-- CreateTable
CREATE TABLE "CollectionAddition" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "items" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "undoneAt" TIMESTAMP(3),

    CONSTRAINT "CollectionAddition_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CollectionAddition_userId_createdAt_idx" ON "CollectionAddition"("userId", "createdAt");

-- AddForeignKey
ALTER TABLE "CollectionAddition" ADD CONSTRAINT "CollectionAddition_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
