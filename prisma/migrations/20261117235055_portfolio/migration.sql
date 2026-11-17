-- CreateTable
CREATE TABLE "PortfolioItem" (
    "id" TEXT NOT NULL,
    "bakeryId" TEXT NOT NULL,
    "imageKey" TEXT NOT NULL,
    "caption" TEXT NOT NULL DEFAULT '',
    "eventType" "EventType" NOT NULL,
    "sizeLabel" TEXT,
    "approxPrice" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PortfolioItem_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PortfolioItem_bakeryId_createdAt_idx" ON "PortfolioItem"("bakeryId", "createdAt");

-- CreateIndex
CREATE INDEX "PortfolioItem_bakeryId_eventType_idx" ON "PortfolioItem"("bakeryId", "eventType");

-- AddForeignKey
ALTER TABLE "PortfolioItem" ADD CONSTRAINT "PortfolioItem_bakeryId_fkey" FOREIGN KEY ("bakeryId") REFERENCES "Bakery"("id") ON DELETE CASCADE ON UPDATE CASCADE;
