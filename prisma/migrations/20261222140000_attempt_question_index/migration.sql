-- Index only: no column, data or constraint changes. Speeds per-question admin figures and "never attempted" lists.
CREATE INDEX "QuestionAttempt_pyqQuestionId_idx" ON "QuestionAttempt"("pyqQuestionId");
CREATE INDEX "NewsQuestionAttempt_newsQuestionId_idx" ON "NewsQuestionAttempt"("newsQuestionId");
