-- CreateTable
CREATE TABLE "NewsPracticeQuestion" (
    "id" UUID NOT NULL,
    "currentAffairId" UUID NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "format" "QuestionFormat" NOT NULL,
    "questionEn" TEXT NOT NULL,
    "options" JSONB NOT NULL,
    "correctLabel" TEXT NOT NULL,
    "explanationEn" TEXT NOT NULL,
    "aiDrafted" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NewsPracticeQuestion_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "NewsPracticeQuestion_currentAffairId_idx" ON "NewsPracticeQuestion"("currentAffairId");

-- AddForeignKey
ALTER TABLE "NewsPracticeQuestion" ADD CONSTRAINT "NewsPracticeQuestion_currentAffairId_fkey" FOREIGN KEY ("currentAffairId") REFERENCES "CurrentAffair"("id") ON DELETE CASCADE ON UPDATE CASCADE;
