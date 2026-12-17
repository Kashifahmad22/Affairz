-- AlterTable
ALTER TABLE "PYQQuestion" ADD COLUMN "currentAffairsLevel" INTEGER,
ADD COLUMN "currentAffairsType" TEXT,
ADD COLUMN "tagReason" TEXT,
ADD COLUMN "tagConfidence" DOUBLE PRECISION,
ADD COLUMN "tagMethod" TEXT,
ADD COLUMN "tagReviewed" BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex
CREATE INDEX "PYQQuestion_currentAffairsLevel_idx" ON "PYQQuestion"("currentAffairsLevel");
