-- design-v2: the admin picks the home page's "Санал болгож буй" bakeries (SPEC-design-v2.md).

ALTER TYPE "AdminActionType" ADD VALUE 'feature_add';
ALTER TYPE "AdminActionType" ADD VALUE 'feature_remove';
ALTER TYPE "AdminActionType" ADD VALUE 'feature_move';

-- CreateTable
CREATE TABLE "FeaturedBakery" (
    "bakeryId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "addedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "addedById" TEXT NOT NULL,

    CONSTRAINT "FeaturedBakery_pkey" PRIMARY KEY ("bakeryId")
);

-- CreateIndex
CREATE INDEX "FeaturedBakery_position_idx" ON "FeaturedBakery"("position");

-- AddForeignKey
ALTER TABLE "FeaturedBakery" ADD CONSTRAINT "FeaturedBakery_bakeryId_fkey" FOREIGN KEY ("bakeryId") REFERENCES "Bakery"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FeaturedBakery" ADD CONSTRAINT "FeaturedBakery_addedById_fkey" FOREIGN KEY ("addedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- At most 8, numbered from 0; the code keeps the numbers contiguous.
ALTER TABLE "FeaturedBakery" ADD CONSTRAINT "FeaturedBakery_position_check" CHECK ("position" >= 0 AND "position" < 8);
