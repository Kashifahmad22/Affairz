-- Answers to AI-drafted current-affairs practice questions, so they count toward a student's streak, activity and practice points.
CREATE TABLE "NewsQuestionAttempt" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "newsQuestionId" UUID NOT NULL,
    "selectedLabel" TEXT,
    "isCorrect" BOOLEAN,
    "points" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "NewsQuestionAttempt_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "NewsQuestionAttempt_userId_createdAt_idx" ON "NewsQuestionAttempt"("userId", "createdAt");
CREATE INDEX "NewsQuestionAttempt_userId_newsQuestionId_idx" ON "NewsQuestionAttempt"("userId", "newsQuestionId");
ALTER TABLE "NewsQuestionAttempt" ADD CONSTRAINT "NewsQuestionAttempt_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "NewsQuestionAttempt" ADD CONSTRAINT "NewsQuestionAttempt_newsQuestionId_fkey" FOREIGN KEY ("newsQuestionId") REFERENCES "NewsPracticeQuestion"("id") ON DELETE CASCADE ON UPDATE CASCADE;
