-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('STUDENT', 'ADMIN');

-- CreateEnum
CREATE TYPE "Language" AS ENUM ('EN', 'HI');

-- CreateEnum
CREATE TYPE "VerificationStatus" AS ENUM ('DRAFT', 'PENDING_REVIEW', 'VERIFIED', 'REJECTED');

-- CreateTable
CREATE TABLE "User" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "preferredLanguage" "Language" NOT NULL DEFAULT 'EN',
    "role" "UserRole" NOT NULL DEFAULT 'STUDENT',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Examination" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Examination_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Subject" (
    "id" UUID NOT NULL,
    "nameEn" TEXT NOT NULL,
    "nameHi" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Subject_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Topic" (
    "id" UUID NOT NULL,
    "subjectId" UUID NOT NULL,
    "nameEn" TEXT NOT NULL,
    "nameHi" TEXT,

    CONSTRAINT "Topic_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CurrentAffair" (
    "id" UUID NOT NULL,
    "headlineEn" TEXT NOT NULL,
    "headlineHi" TEXT,
    "summaryEn" TEXT NOT NULL,
    "summaryHi" TEXT,
    "contentEn" TEXT NOT NULL,
    "contentHi" TEXT,
    "importantFacts" JSONB,
    "sourceName" TEXT NOT NULL,
    "sourceUrl" TEXT,
    "publishedAt" TIMESTAMP(3) NOT NULL,
    "status" "VerificationStatus" NOT NULL DEFAULT 'DRAFT',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CurrentAffair_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CurrentAffairSubject" (
    "currentAffairId" UUID NOT NULL,
    "subjectId" UUID NOT NULL,

    CONSTRAINT "CurrentAffairSubject_pkey" PRIMARY KEY ("currentAffairId","subjectId")
);

-- CreateTable
CREATE TABLE "CurrentAffairTopic" (
    "currentAffairId" UUID NOT NULL,
    "topicId" UUID NOT NULL,

    CONSTRAINT "CurrentAffairTopic_pkey" PRIMARY KEY ("currentAffairId","topicId")
);

-- CreateTable
CREATE TABLE "PYQPaper" (
    "id" UUID NOT NULL,
    "examinationId" UUID NOT NULL,
    "year" INTEGER NOT NULL,
    "paperName" TEXT NOT NULL,
    "sourceDocument" TEXT,
    "verificationStatus" "VerificationStatus" NOT NULL DEFAULT 'DRAFT',

    CONSTRAINT "PYQPaper_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PYQQuestion" (
    "id" UUID NOT NULL,
    "paperId" UUID NOT NULL,
    "subjectId" UUID,
    "questionNumber" INTEGER,
    "questionEn" TEXT NOT NULL,
    "questionHi" TEXT,
    "explanationEn" TEXT,
    "explanationHi" TEXT,
    "correctOptionId" UUID,
    "verificationStatus" "VerificationStatus" NOT NULL DEFAULT 'DRAFT',

    CONSTRAINT "PYQQuestion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QuestionOption" (
    "id" UUID NOT NULL,
    "questionId" UUID NOT NULL,
    "label" TEXT NOT NULL,
    "textEn" TEXT NOT NULL,
    "textHi" TEXT,

    CONSTRAINT "QuestionOption_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NewsPYQMapping" (
    "currentAffairId" UUID NOT NULL,
    "pyqQuestionId" UUID NOT NULL,
    "examinationId" UUID NOT NULL,
    "relevanceNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NewsPYQMapping_pkey" PRIMARY KEY ("currentAffairId","pyqQuestionId")
);

-- CreateTable
CREATE TABLE "UserBookmark" (
    "userId" UUID NOT NULL,
    "pyqQuestionId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UserBookmark_pkey" PRIMARY KEY ("userId","pyqQuestionId")
);

-- CreateTable
CREATE TABLE "QuestionAttempt" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "pyqQuestionId" UUID NOT NULL,
    "selectedOptionId" UUID,
    "isCorrect" BOOLEAN,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "QuestionAttempt_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "Examination_code_key" ON "Examination"("code");

-- CreateIndex
CREATE UNIQUE INDEX "Topic_subjectId_nameEn_key" ON "Topic"("subjectId", "nameEn");

-- CreateIndex
CREATE INDEX "CurrentAffair_publishedAt_idx" ON "CurrentAffair"("publishedAt");

-- CreateIndex
CREATE INDEX "CurrentAffair_status_idx" ON "CurrentAffair"("status");

-- CreateIndex
CREATE UNIQUE INDEX "PYQPaper_examinationId_year_paperName_key" ON "PYQPaper"("examinationId", "year", "paperName");

-- CreateIndex
CREATE UNIQUE INDEX "PYQQuestion_correctOptionId_key" ON "PYQQuestion"("correctOptionId");

-- CreateIndex
CREATE INDEX "PYQQuestion_paperId_idx" ON "PYQQuestion"("paperId");

-- CreateIndex
CREATE INDEX "PYQQuestion_subjectId_idx" ON "PYQQuestion"("subjectId");

-- CreateIndex
CREATE UNIQUE INDEX "QuestionOption_questionId_label_key" ON "QuestionOption"("questionId", "label");

-- CreateIndex
CREATE INDEX "NewsPYQMapping_examinationId_idx" ON "NewsPYQMapping"("examinationId");

-- CreateIndex
CREATE INDEX "QuestionAttempt_userId_createdAt_idx" ON "QuestionAttempt"("userId", "createdAt");

-- AddForeignKey
ALTER TABLE "Topic" ADD CONSTRAINT "Topic_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "Subject"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CurrentAffairSubject" ADD CONSTRAINT "CurrentAffairSubject_currentAffairId_fkey" FOREIGN KEY ("currentAffairId") REFERENCES "CurrentAffair"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CurrentAffairSubject" ADD CONSTRAINT "CurrentAffairSubject_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "Subject"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CurrentAffairTopic" ADD CONSTRAINT "CurrentAffairTopic_currentAffairId_fkey" FOREIGN KEY ("currentAffairId") REFERENCES "CurrentAffair"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CurrentAffairTopic" ADD CONSTRAINT "CurrentAffairTopic_topicId_fkey" FOREIGN KEY ("topicId") REFERENCES "Topic"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PYQPaper" ADD CONSTRAINT "PYQPaper_examinationId_fkey" FOREIGN KEY ("examinationId") REFERENCES "Examination"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PYQQuestion" ADD CONSTRAINT "PYQQuestion_paperId_fkey" FOREIGN KEY ("paperId") REFERENCES "PYQPaper"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PYQQuestion" ADD CONSTRAINT "PYQQuestion_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "Subject"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PYQQuestion" ADD CONSTRAINT "PYQQuestion_correctOptionId_fkey" FOREIGN KEY ("correctOptionId") REFERENCES "QuestionOption"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuestionOption" ADD CONSTRAINT "QuestionOption_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "PYQQuestion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NewsPYQMapping" ADD CONSTRAINT "NewsPYQMapping_currentAffairId_fkey" FOREIGN KEY ("currentAffairId") REFERENCES "CurrentAffair"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NewsPYQMapping" ADD CONSTRAINT "NewsPYQMapping_pyqQuestionId_fkey" FOREIGN KEY ("pyqQuestionId") REFERENCES "PYQQuestion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NewsPYQMapping" ADD CONSTRAINT "NewsPYQMapping_examinationId_fkey" FOREIGN KEY ("examinationId") REFERENCES "Examination"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserBookmark" ADD CONSTRAINT "UserBookmark_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserBookmark" ADD CONSTRAINT "UserBookmark_pyqQuestionId_fkey" FOREIGN KEY ("pyqQuestionId") REFERENCES "PYQQuestion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuestionAttempt" ADD CONSTRAINT "QuestionAttempt_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuestionAttempt" ADD CONSTRAINT "QuestionAttempt_pyqQuestionId_fkey" FOREIGN KEY ("pyqQuestionId") REFERENCES "PYQQuestion"("id") ON DELETE CASCADE ON UPDATE CASCADE;
