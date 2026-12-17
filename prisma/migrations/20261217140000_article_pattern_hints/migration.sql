-- AlterTable
ALTER TABLE "CurrentAffair" ADD COLUMN "caType" TEXT,
ADD COLUMN "likelyFormats" TEXT[] DEFAULT ARRAY[]::TEXT[];
