-- CreateTable
CREATE TABLE "HiddenImage" (
    "imageKey" TEXT NOT NULL,
    "bakeryId" TEXT NOT NULL,
    "hiddenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HiddenImage_pkey" PRIMARY KEY ("imageKey")
);

-- CreateIndex
CREATE INDEX "HiddenImage_bakeryId_idx" ON "HiddenImage"("bakeryId");

-- AddForeignKey
ALTER TABLE "HiddenImage" ADD CONSTRAINT "HiddenImage_bakeryId_fkey" FOREIGN KEY ("bakeryId") REFERENCES "Bakery"("id") ON DELETE CASCADE ON UPDATE CASCADE;
