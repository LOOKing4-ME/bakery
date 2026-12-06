-- cake-builder: the catalog choices each тогооч makes, with prices (SPEC-cake-builder.md).

-- CreateEnum
CREATE TYPE "CakeChoiceKind" AS ENUM ('shape', 'size', 'tier', 'flavor', 'color', 'decoration', 'writing');

-- AlterTable
ALTER TABLE "StorefrontProfile" ADD COLUMN     "customCakes" BOOLEAN NOT NULL DEFAULT true;

-- CreateTable
CREATE TABLE "CakeChoice" (
    "id" TEXT NOT NULL,
    "bakeryId" TEXT NOT NULL,
    "kind" "CakeChoiceKind" NOT NULL,
    "key" TEXT NOT NULL,
    "name" TEXT,
    "hex" TEXT,
    "price" INTEGER NOT NULL DEFAULT 0,
    "minGrams" INTEGER,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "position" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CakeChoice_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "CakeChoice_bakeryId_kind_key_key" ON "CakeChoice"("bakeryId", "kind", "key");

-- AddForeignKey
ALTER TABLE "CakeChoice" ADD CONSTRAINT "CakeChoice_bakeryId_fkey" FOREIGN KEY ("bakeryId") REFERENCES "Bakery"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Prices are whole tögrög, never negative; a tier's minimum weight is positive.
ALTER TABLE "CakeChoice" ADD CONSTRAINT "CakeChoice_price_check" CHECK ("price" >= 0);
ALTER TABLE "CakeChoice" ADD CONSTRAINT "CakeChoice_minGrams_check" CHECK ("minGrams" IS NULL OR "minGrams" > 0);
