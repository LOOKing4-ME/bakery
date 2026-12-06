-- CreateEnum
CREATE TYPE "LegalType" AS ENUM ('individual', 'llc');

-- CreateEnum
CREATE TYPE "BankCode" AS ENUM ('khan', 'golomt', 'tdb', 'xac', 'state', 'capitron', 'bogd', 'mbank', 'arig', 'transport', 'nib', 'credit', 'chinggis_khaan');

-- AlterTable
ALTER TABLE "Bakery" ADD COLUMN     "accountHolder" TEXT,
ADD COLUMN     "accountLast4" TEXT,
ADD COLUMN     "accountNoEnc" TEXT,
ADD COLUMN     "address" TEXT,
ADD COLUMN     "bank" "BankCode",
ADD COLUMN     "bankVerified" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "legalType" "LegalType",
ADD COLUMN     "registerNo" TEXT;
