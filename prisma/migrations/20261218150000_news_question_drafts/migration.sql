-- Questions added later to an article that is already published start as drafts (published = false) and reach students
-- only after an admin publishes them. Every existing question stays visible.
ALTER TABLE "NewsPracticeQuestion" ADD COLUMN "published" BOOLEAN NOT NULL DEFAULT true;
CREATE INDEX "NewsPracticeQuestion_published_idx" ON "NewsPracticeQuestion"("published");
