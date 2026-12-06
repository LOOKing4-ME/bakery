-- AlterTable
ALTER TABLE "StorefrontProfile" ADD COLUMN "deliveryWanted" BOOLEAN NOT NULL DEFAULT false;

-- Bakeries that already deliver want to.
UPDATE "StorefrontProfile" SET "deliveryWanted" = "deliveryEnabled";
