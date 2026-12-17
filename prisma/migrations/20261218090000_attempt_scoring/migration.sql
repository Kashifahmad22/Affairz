-- Scored attempts: mode (exam marking vs practice points) and the points an attempt earned.
CREATE TYPE "AttemptMode" AS ENUM ('PYQ', 'PRACTICE');

ALTER TABLE "PYQPaper" ADD COLUMN "marksPerQuestion" DOUBLE PRECISION,
ADD COLUMN "negativeMarks" DOUBLE PRECISION,
ADD COLUMN "markingNote" TEXT;

ALTER TABLE "QuestionAttempt" ADD COLUMN "mode" "AttemptMode" NOT NULL DEFAULT 'PRACTICE',
ADD COLUMN "points" DOUBLE PRECISION NOT NULL DEFAULT 0;

-- Earlier attempts were practice attempts: 1 point for a correct answer, 0 otherwise.
UPDATE "QuestionAttempt" SET "points" = 1 WHERE "isCorrect" = true;

CREATE INDEX "QuestionAttempt_userId_pyqQuestionId_idx" ON "QuestionAttempt"("userId", "pyqQuestionId");

-- UPPCS Prelims scheme as printed on the 2025 question booklet: 150 questions, 200 marks, equal marks,
-- and a penalty of one-third of a question's marks for a wrong answer. Unanswered questions score 0.
UPDATE "PYQPaper" p SET
  "marksPerQuestion" = 200.0 / 150,
  "negativeMarks" = 200.0 / 150 / 3,
  "markingNote" = 'UPPCS Prelims: 200 marks for 150 questions, one-third of the marks deducted for a wrong answer (as printed on the 2025 question booklet).'
FROM "Examination" e
WHERE e."id" = p."examinationId" AND e."code" = 'UPPCS' AND p."stage" = 'PRELIMS';
