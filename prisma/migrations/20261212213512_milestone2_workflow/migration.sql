-- CreateEnum
CREATE TYPE "PublicationStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "QuestionFormat" AS ENUM ('SINGLE_CORRECT', 'MULTIPLE_STATEMENTS', 'ASSERTION_REASON', 'MATCH_FOLLOWING', 'CHRONOLOGY');

-- AlterTable
ALTER TABLE "CurrentAffair" ADD COLUMN     "category" TEXT,
ADD COLUMN     "publicationStatus" "PublicationStatus" NOT NULL DEFAULT 'DRAFT';

-- AlterTable
ALTER TABLE "PYQQuestion" ADD COLUMN     "format" "QuestionFormat" NOT NULL DEFAULT 'SINGLE_CORRECT',
ADD COLUMN     "originalLanguage" "Language" NOT NULL DEFAULT 'EN',
ADD COLUMN     "publicationStatus" "PublicationStatus" NOT NULL DEFAULT 'DRAFT',
ADD COLUMN     "sourceDocument" TEXT,
ADD COLUMN     "topicId" UUID;

-- CreateTable
CREATE TABLE "CurrentAffairExamination" (
    "currentAffairId" UUID NOT NULL,
    "examinationId" UUID NOT NULL,

    CONSTRAINT "CurrentAffairExamination_pkey" PRIMARY KEY ("currentAffairId","examinationId")
);

-- CreateIndex
CREATE INDEX "PYQQuestion_topicId_idx" ON "PYQQuestion"("topicId");

-- AddForeignKey
ALTER TABLE "CurrentAffairExamination" ADD CONSTRAINT "CurrentAffairExamination_currentAffairId_fkey" FOREIGN KEY ("currentAffairId") REFERENCES "CurrentAffair"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CurrentAffairExamination" ADD CONSTRAINT "CurrentAffairExamination_examinationId_fkey" FOREIGN KEY ("examinationId") REFERENCES "Examination"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PYQQuestion" ADD CONSTRAINT "PYQQuestion_topicId_fkey" FOREIGN KEY ("topicId") REFERENCES "Topic"("id") ON DELETE SET NULL ON UPDATE CASCADE;
