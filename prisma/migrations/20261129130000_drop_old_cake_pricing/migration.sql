-- DropForeignKey
ALTER TABLE "CakeOption" DROP CONSTRAINT "CakeOption_groupId_fkey";

-- DropForeignKey
ALTER TABLE "CakeSize" DROP CONSTRAINT "CakeSize_bakeryId_fkey";

-- DropForeignKey
ALTER TABLE "OptionGroup" DROP CONSTRAINT "OptionGroup_bakeryId_fkey";

-- DropTable
DROP TABLE "CakeOption";

-- DropTable
DROP TABLE "CakeSize";

-- DropTable
DROP TABLE "OptionGroup";

