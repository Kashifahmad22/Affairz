-- CreateEnum
CREATE TYPE "RelevanceStrength" AS ENUM ('HIGH', 'MEDIUM', 'LOW');

-- AlterTable
ALTER TABLE "NewsPYQMapping" ADD COLUMN     "relevanceStrength" "RelevanceStrength" NOT NULL DEFAULT 'MEDIUM';

-- CreateTable
CREATE TABLE "SubjectExamination" (
    "subjectId" UUID NOT NULL,
    "examinationId" UUID NOT NULL,

    CONSTRAINT "SubjectExamination_pkey" PRIMARY KEY ("subjectId","examinationId")
);

-- CreateTable
CREATE TABLE "CurrentAffairBookmark" (
    "userId" UUID NOT NULL,
    "currentAffairId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CurrentAffairBookmark_pkey" PRIMARY KEY ("userId","currentAffairId")
);

-- CreateIndex
CREATE INDEX "CurrentAffairBookmark_userId_createdAt_idx" ON "CurrentAffairBookmark"("userId", "createdAt");

-- AddForeignKey
ALTER TABLE "SubjectExamination" ADD CONSTRAINT "SubjectExamination_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "Subject"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SubjectExamination" ADD CONSTRAINT "SubjectExamination_examinationId_fkey" FOREIGN KEY ("examinationId") REFERENCES "Examination"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CurrentAffairBookmark" ADD CONSTRAINT "CurrentAffairBookmark_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CurrentAffairBookmark" ADD CONSTRAINT "CurrentAffairBookmark_currentAffairId_fkey" FOREIGN KEY ("currentAffairId") REFERENCES "CurrentAffair"("id") ON DELETE CASCADE ON UPDATE CASCADE;
