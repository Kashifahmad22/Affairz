-- CreateEnum
CREATE TYPE "SourceKind" AS ENUM ('NEWSPAPER_EDITORIAL', 'NEWS_REPORT', 'GOVERNMENT', 'MAGAZINE', 'OFFICIAL_COMMISSION', 'OTHER');

-- CreateEnum
CREATE TYPE "DisplayPolicy" AS ENUM ('SUMMARY_WITH_LINK', 'FULL_TEXT_LICENSED');

-- CreateEnum
CREATE TYPE "ContentKind" AS ENUM ('EDITORIAL', 'NEWS', 'EXPLAINER');

-- CreateEnum
CREATE TYPE "ExamStage" AS ENUM ('PRELIMS', 'MAINS');

-- CreateEnum
CREATE TYPE "ExtractionMethod" AS ENUM ('MANUAL', 'PDF_TEXT', 'OCR', 'AI');

-- CreateEnum
CREATE TYPE "AnswerKeyKind" AS ENUM ('PROVISIONAL', 'FINAL', 'NONE');

-- CreateEnum
CREATE TYPE "ImportKind" AS ENUM ('PYQ', 'ARTICLE');

-- CreateEnum
CREATE TYPE "ImportItemStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "JudgmentLabel" AS ENUM ('HIGH', 'MEDIUM', 'LOW', 'NOT_RELATED');

-- CreateEnum
CREATE TYPE "EvalKind" AS ENUM ('LINKING', 'BACKTEST');

-- AlterEnum
ALTER TYPE "QuestionFormat" ADD VALUE 'DESCRIPTIVE';

-- AlterTable
ALTER TABLE "CurrentAffair" ADD COLUMN     "aiDrafted" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "contentKind" "ContentKind" NOT NULL DEFAULT 'NEWS',
ADD COLUMN     "originalUrl" TEXT,
ADD COLUMN     "retrievedAt" TIMESTAMP(3),
ADD COLUMN     "reviewedAt" TIMESTAMP(3),
ADD COLUMN     "reviewedById" UUID,
ADD COLUMN     "sourceId" UUID,
ADD COLUMN     "sourceText" TEXT;

-- AlterTable
ALTER TABLE "PYQPaper" ADD COLUMN     "answerKeyFileSha256" TEXT,
ADD COLUMN     "answerKeyKind" "AnswerKeyKind" NOT NULL DEFAULT 'NONE',
ADD COLUMN     "bookletSeries" TEXT,
ADD COLUMN     "fileName" TEXT,
ADD COLUMN     "fileSha256" TEXT,
ADD COLUMN     "heldOn" DATE,
ADD COLUMN     "officialUrl" TEXT,
ADD COLUMN     "paperCode" TEXT,
ADD COLUMN     "sourceId" UUID,
ADD COLUMN     "stage" "ExamStage" NOT NULL DEFAULT 'PRELIMS';

-- AlterTable
ALTER TABLE "PYQQuestion" ADD COLUMN     "contentHash" TEXT,
ADD COLUMN     "extractionConfidence" DOUBLE PRECISION,
ADD COLUMN     "extractionMethod" "ExtractionMethod" NOT NULL DEFAULT 'MANUAL',
ADD COLUMN     "marks" INTEGER,
ADD COLUMN     "pageNumber" INTEGER,
ADD COLUMN     "reviewedAt" TIMESTAMP(3),
ADD COLUMN     "reviewedById" UUID,
ADD COLUMN     "wordLimit" INTEGER;

-- CreateTable
CREATE TABLE "Source" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "kind" "SourceKind" NOT NULL,
    "homepageUrl" TEXT,
    "language" "Language" NOT NULL DEFAULT 'EN',
    "displayPolicy" "DisplayPolicy" NOT NULL DEFAULT 'SUMMARY_WITH_LINK',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Source_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ImportBatch" (
    "id" UUID NOT NULL,
    "kind" "ImportKind" NOT NULL,
    "formatVersion" INTEGER NOT NULL,
    "fileName" TEXT,
    "fileSha256" TEXT,
    "toolVersion" TEXT,
    "createdById" UUID NOT NULL,
    "itemCount" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ImportBatch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ImportItem" (
    "id" UUID NOT NULL,
    "batchId" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "payload" JSONB NOT NULL,
    "status" "ImportItemStatus" NOT NULL DEFAULT 'PENDING',
    "duplicateOfQuestionId" UUID,
    "reviewNote" TEXT,
    "reviewedById" UUID,
    "reviewedAt" TIMESTAMP(3),
    "createdRecordId" UUID,

    CONSTRAINT "ImportItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EvalJudgment" (
    "currentAffairId" UUID NOT NULL,
    "pyqQuestionId" UUID NOT NULL,
    "label" "JudgmentLabel" NOT NULL,
    "judgedById" UUID NOT NULL,
    "judgedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "note" TEXT,

    CONSTRAINT "EvalJudgment_pkey" PRIMARY KEY ("currentAffairId","pyqQuestionId")
);

-- CreateTable
CREATE TABLE "EvalRun" (
    "id" UUID NOT NULL,
    "kind" "EvalKind" NOT NULL,
    "method" TEXT NOT NULL,
    "params" JSONB NOT NULL,
    "gitSha" TEXT,
    "datasetSummary" JSONB NOT NULL,
    "metrics" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EvalRun_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EvalMiss" (
    "id" UUID NOT NULL,
    "runId" UUID NOT NULL,
    "detail" JSONB NOT NULL,

    CONSTRAINT "EvalMiss_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Source_name_key" ON "Source"("name");

-- CreateIndex
CREATE INDEX "ImportItem_status_idx" ON "ImportItem"("status");

-- CreateIndex
CREATE UNIQUE INDEX "ImportItem_batchId_position_key" ON "ImportItem"("batchId", "position");

-- CreateIndex
CREATE INDEX "PYQQuestion_contentHash_idx" ON "PYQQuestion"("contentHash");

-- AddForeignKey
ALTER TABLE "CurrentAffair" ADD CONSTRAINT "CurrentAffair_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "Source"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CurrentAffair" ADD CONSTRAINT "CurrentAffair_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PYQPaper" ADD CONSTRAINT "PYQPaper_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "Source"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PYQQuestion" ADD CONSTRAINT "PYQQuestion_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ImportBatch" ADD CONSTRAINT "ImportBatch_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ImportItem" ADD CONSTRAINT "ImportItem_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "ImportBatch"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EvalJudgment" ADD CONSTRAINT "EvalJudgment_currentAffairId_fkey" FOREIGN KEY ("currentAffairId") REFERENCES "CurrentAffair"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EvalJudgment" ADD CONSTRAINT "EvalJudgment_pyqQuestionId_fkey" FOREIGN KEY ("pyqQuestionId") REFERENCES "PYQQuestion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EvalJudgment" ADD CONSTRAINT "EvalJudgment_judgedById_fkey" FOREIGN KEY ("judgedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EvalMiss" ADD CONSTRAINT "EvalMiss_runId_fkey" FOREIGN KEY ("runId") REFERENCES "EvalRun"("id") ON DELETE CASCADE ON UPDATE CASCADE;
