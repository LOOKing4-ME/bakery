/*
  Warnings:

  - You are about to drop the `PasswordResetToken` table. If the table is not empty, all the data it contains will be lost.
  - Added the required column `purpose` to the `OtpChallenge` table without a default value. This is not possible if the table is not empty.

*/
-- CreateEnum
CREATE TYPE "OtpPurpose" AS ENUM ('register', 'reset');

-- DropForeignKey
ALTER TABLE "PasswordResetToken" DROP CONSTRAINT "PasswordResetToken_userId_fkey";

-- DropIndex
DROP INDEX "OtpChallenge_phone_createdAt_idx";

-- Outstanding codes live 5 minutes and predate the purpose column; drop them.
DELETE FROM "OtpChallenge";

-- AlterTable
ALTER TABLE "OtpChallenge" ADD COLUMN     "payload" JSONB,
ADD COLUMN     "purpose" "OtpPurpose" NOT NULL;

-- DropTable
DROP TABLE "PasswordResetToken";

-- CreateTable
CREATE TABLE "Cooldown" (
    "key" TEXT NOT NULL,
    "until" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Cooldown_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE INDEX "OtpChallenge_phone_purpose_createdAt_idx" ON "OtpChallenge"("phone", "purpose", "createdAt");
