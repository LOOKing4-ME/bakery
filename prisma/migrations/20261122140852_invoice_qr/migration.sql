-- AlterTable
ALTER TABLE "Invoice" ADD COLUMN     "links" JSONB NOT NULL DEFAULT '[]',
ADD COLUMN     "qrImage" TEXT,
ADD COLUMN     "qrText" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "shortUrl" TEXT;
