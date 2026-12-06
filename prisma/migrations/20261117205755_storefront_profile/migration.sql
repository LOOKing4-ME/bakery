-- CreateEnum
CREATE TYPE "District" AS ENUM ('baganuur', 'bagakhangai', 'bayangol', 'bayanzurkh', 'nalaikh', 'songinokhairkhan', 'sukhbaatar', 'khan_uul', 'chingeltei');

-- CreateEnum
CREATE TYPE "EventType" AS ENUM ('birthday', 'wedding', 'engagement', 'kids', 'corporate', 'anniversary', 'other');

-- CreateTable
CREATE TABLE "StorefrontProfile" (
    "bakeryId" TEXT NOT NULL,
    "about" TEXT NOT NULL DEFAULT '',
    "hours" TEXT NOT NULL DEFAULT '',
    "district" "District",
    "eventTypes" "EventType"[],
    "logoKey" TEXT,
    "coverKey" TEXT,
    "minLeadDays" INTEGER NOT NULL DEFAULT 1,
    "pickupEnabled" BOOLEAN NOT NULL DEFAULT true,
    "deliveryEnabled" BOOLEAN NOT NULL DEFAULT false,
    "deliveryFee" INTEGER NOT NULL DEFAULT 0,
    "deliveryDistricts" "District"[],
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StorefrontProfile_pkey" PRIMARY KEY ("bakeryId")
);

-- AddForeignKey
ALTER TABLE "StorefrontProfile" ADD CONSTRAINT "StorefrontProfile_bakeryId_fkey" FOREIGN KEY ("bakeryId") REFERENCES "Bakery"("id") ON DELETE CASCADE ON UPDATE CASCADE;
